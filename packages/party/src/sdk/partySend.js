// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { buildExpectedOutputs } from '../../../core/src/flows/confirmChecks.js';
import { t } from '../../../core/src/i18n/index.js';
import { CounterpartyComposeClient } from '../../../protocol-counterparty/src/compose.ts';
import { CounterpartyBroadcastClient } from '../../../protocol-counterparty/src/broadcast.ts';
import { DogepartyComposeClient } from '../../../protocol-dogeparty/src/compose.ts';
import { DogepartyBroadcastClient } from '../../../protocol-dogeparty/src/broadcast.ts';
import { actionCapability } from '../capabilities/actionCapabilities.js';
import { inspectPartyConfirmAction, partyConfirmMismatchError } from '../confirm/actionDescriptions.js';
import { protocolToWalletAddress, walletToProtocolAddress } from './addressForms.js';
import { mapPartyActionRequest, partyActionRoute } from './partyActions.js';
import { partyCarrierPlan } from './partyCarriers.js';

const PARTY_MEMO_MAX_BYTES = 34;
const OP_RETURN_OUTPUT_LIMIT_ERROR = 'One OP_RETURN output per transaction';

function bytesHex(value) {
    return Array.from(value, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function memoIsHex(value) {
    return value === true || value === 1 || value === '1';
}

function partyMemo(value, hexFlag, label) {
    const memo = String(value ?? '');
    const isHex = memoIsHex(hexFlag);
    let bytes;
    if (isHex) {
        if (memo.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(memo)) {
            throw new TypeError(`${label} must be even-length hexadecimal`);
        }
        bytes = memo.length / 2;
    } else {
        bytes = new TextEncoder().encode(memo).length;
    }
    if (bytes > PARTY_MEMO_MAX_BYTES) {
        throw new RangeError(`${label} exceeds the ${PARTY_MEMO_MAX_BYTES}-byte protocol limit`);
    }
    return { memo, isHex };
}

function withoutMemoHexFields(actionData) {
    const params = actionData?.params ?? {};
    if (params.MEMO_IS_HEX === undefined
        && (!Array.isArray(params.LEGS)
            || params.LEGS.every((leg) => leg?.MEMO_IS_HEX === undefined))) {
        return actionData;
    }
    const rest = { ...params };
    delete rest.MEMO_IS_HEX;
    const legs = rest.LEGS;
    return {
        ...actionData,
        params: {
            ...rest,
            ...(Array.isArray(legs) ? {
                LEGS: legs.map((leg) => {
                    if (!leg || typeof leg !== 'object' || Array.isArray(leg)) return leg;
                    const legRest = { ...leg };
                    delete legRest.MEMO_IS_HEX;
                    return legRest;
                }),
            } : {}),
        },
    };
}

function mpmaMemoParams(params) {
    const legs = Array.isArray(params.LEGS) ? params.LEGS : [];
    const memos = legs.map((leg, index) => partyMemo(
        leg?.MEMO ?? params.MEMO ?? '',
        leg?.MEMO_IS_HEX ?? params.MEMO_IS_HEX,
        `Send leg ${index + 1} memo`,
    ));
    if (!memos.some(({ memo }) => memo !== '')) return {};
    return {
        memos: memos.map(({ memo }) => memo),
        memos_are_hex: memos.map(({ isHex }) => isHex),
    };
}

function hexBytes(value) {
    if (typeof value !== 'string' || value.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(value)) {
        throw new TypeError('PartyWallet transaction must be even-length hexadecimal');
    }
    return Uint8Array.from(value.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
}

function concatBytes(...parts) {
    const output = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
    let offset = 0;
    for (const part of parts) {
        output.set(part, offset);
        offset += part.length;
    }
    return output;
}

function dogepartyAddress(value, config) {
    return walletToProtocolAddress(value, config);
}

function dogecoinCoreAddress(value, config) {
    return protocolToWalletAddress(value, config);
}

function isDispenserBuySummary(value) {
    const summary = typeof value === 'string' ? value.trim() : '';
    return summary.startsWith('Buy ') && summary.includes(' from dispenser #');
}

function compactSizeBytes(value) {
    if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('Invalid compact size');
    if (value < 0xfd) return Uint8Array.of(value);
    if (value <= 0xffff) return Uint8Array.of(0xfd, value & 0xff, value >>> 8);
    if (value <= 0xffff_ffff) {
        return Uint8Array.of(0xfe, value & 0xff, value >>> 8, value >>> 16, value >>> 24);
    }
    throw new RangeError('Compact size is too large');
}

function u64(value) {
    let remaining = BigInt(value);
    const bytes = new Uint8Array(8);
    for (let index = 0; index < bytes.length; index += 1) {
        bytes[index] = Number(remaining & 0xffn);
        remaining >>= 8n;
    }
    return bytes;
}

function psbtHex(value) {
    if (typeof value !== 'string' || value.length === 0) {
        throw new Error('PartyWallet compose result has no PSBT');
    }
    if (/^(?:[0-9a-f]{2})+$/i.test(value)) return value.toLowerCase();
    try {
        return Array.from(globalThis.atob(value), (character) => character.codePointAt(0))
            .map((byte) => byte.toString(16).padStart(2, '0'))
            .join('');
    } catch {
        throw new Error('PartyWallet compose result contains an invalid PSBT');
    }
}

function compactSize(bytes, cursor) {
    const prefix = bytes[cursor.offset++];
    if (prefix < 0xfd) return prefix;
    const length = prefix === 0xfd ? 2 : prefix === 0xfe ? 4 : 8;
    let value = 0n;
    for (let index = 0; index < length; index += 1) {
        value |= BigInt(bytes[cursor.offset++]) << BigInt(index * 8);
    }
    const number = Number(value);
    if (!Number.isSafeInteger(number)) throw new Error('PartyWallet compose returned a malformed PSBT');
    return number;
}

function take(bytes, cursor, length) {
    if (cursor.offset + length > bytes.length) throw new Error('PartyWallet transaction is truncated');
    const value = bytes.subarray(cursor.offset, cursor.offset + length);
    cursor.offset += length;
    return value;
}

function parsedTransaction(value) {
    const bytes = typeof value === 'string' ? hexBytes(value) : value;
    const cursor = { offset: 0 };
    const version = bytesHex(take(bytes, cursor, 4));
    const inputCount = compactSize(bytes, cursor);
    const inputs = [];
    for (let index = 0; index < inputCount; index += 1) {
        const hash = take(bytes, cursor, 32);
        const vout = take(bytes, cursor, 4);
        inputs.push({
            txid: bytesHex(Uint8Array.from(hash).reverse()),
            vout: vout[0] | (vout[1] << 8) | (vout[2] << 16) | (vout[3] << 24),
        });
        take(bytes, cursor, compactSize(bytes, cursor));
        take(bytes, cursor, 4);
    }
    const outputCount = compactSize(bytes, cursor);
    const outputs = [];
    for (let index = 0; index < outputCount; index += 1) {
        const amount = take(bytes, cursor, 8);
        let valueSats = 0n;
        for (let byte = 0; byte < amount.length; byte += 1) {
            valueSats |= BigInt(amount[byte]) << BigInt(byte * 8);
        }
        outputs.push({ value: valueSats, scriptPubKey: take(bytes, cursor, compactSize(bytes, cursor)) });
    }
    const locktime = bytesHex(take(bytes, cursor, 4));
    if (cursor.offset !== bytes.length) throw new Error('PartyWallet transaction has trailing data');
    return { bytes, version, locktime, inputCount, outputCount, inputs, outputs };
}

// PartyWallet fork seam: Refuse compose replies whose raw transaction disagrees with their PSBT.
function assertComposeTransactionMatchesPsbt(composed, psbtTransaction) {
    if (composed.rawtransaction == null || composed.rawtransaction === '') return;
    let transaction;
    try {
        transaction = parsedTransaction(composed.rawtransaction);
    } catch {
        throw partyConfirmMismatchError();
    }
    const matches = transaction.version === psbtTransaction.version
        && transaction.locktime === psbtTransaction.locktime
        && transaction.inputCount === psbtTransaction.inputCount
        && transaction.outputCount === psbtTransaction.outputCount
        && transaction.inputs.every((input, index) => (
            input.txid === psbtTransaction.inputs[index].txid
            && input.vout === psbtTransaction.inputs[index].vout
        ))
        && transaction.outputs.every((output, index) => (
            output.value === psbtTransaction.outputs[index].value
            && bytesHex(output.scriptPubKey) === bytesHex(psbtTransaction.outputs[index].scriptPubKey)
        ));
    if (!matches) throw partyConfirmMismatchError();
}

function unsignedTransaction(psbt) {
    const bytes = Uint8Array.from(psbt.match(/../g), (pair) => Number.parseInt(pair, 16));
    if (bytesHex(bytes.subarray(0, 5)) !== '70736274ff') {
        throw new Error('PartyWallet compose result contains an invalid PSBT');
    }
    const cursor = { offset: 5 };
    while (cursor.offset < bytes.length) {
        const keyLength = compactSize(bytes, cursor);
        if (keyLength === 0) break;
        const key = bytes.subarray(cursor.offset, cursor.offset + keyLength);
        cursor.offset += keyLength;
        const valueLength = compactSize(bytes, cursor);
        const value = bytes.subarray(cursor.offset, cursor.offset + valueLength);
        cursor.offset += valueLength;
        if (key.length === 1 && key[0] === 0) return bytesHex(value);
    }
    throw new Error('PartyWallet compose PSBT has no unsigned transaction');
}

function signalReplaceByFee(psbt) {
    const bytes = hexBytes(psbt);
    if (bytesHex(bytes.subarray(0, 5)) !== '70736274ff') {
        throw new Error('PartyWallet compose result contains an invalid PSBT');
    }
    const cursor = { offset: 5 };
    while (cursor.offset < bytes.length) {
        const keyLength = compactSize(bytes, cursor);
        if (keyLength === 0) break;
        const key = take(bytes, cursor, keyLength);
        const valueLength = compactSize(bytes, cursor);
        const value = take(bytes, cursor, valueLength);
        if (key.length !== 1 || key[0] !== 0) continue;

        const txCursor = { offset: 4 };
        const inputCount = compactSize(value, txCursor);
        for (let index = 0; index < inputCount; index += 1) {
            take(value, txCursor, 36);
            take(value, txCursor, compactSize(value, txCursor));
            const sequence = take(value, txCursor, 4);
            const current = sequence[0] | (sequence[1] << 8)
                | (sequence[2] << 16) | (sequence[3] << 24);
            if ((current >>> 0) >= 0xffff_fffe) sequence.set([0xfd, 0xff, 0xff, 0xff]);
        }
        return bytesHex(bytes);
    }
    throw new Error('PartyWallet compose PSBT has no unsigned transaction');
}

async function previousTransaction(txid, servers, fetch) {
    let lastError;
    for (const server of servers) {
        const url = `${server.replace(/\/+$/, '')}/v2/bitcoin/transactions/${txid}?result_format=json`;
        try {
            const response = await fetch(url, { headers: { accept: 'application/json' } });
            const payload = await response.json();
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const result = payload?.result ?? payload;
            const hex = result?.hex ?? result?.rawtransaction ?? result?.raw_transaction;
            if (typeof hex === 'string' && /^(?:[0-9a-f]{2})+$/i.test(hex)) return hex;
            throw new Error('response has no raw transaction');
        } catch (error) {
            lastError = error;
        }
    }
    throw new Error(`PartyWallet could not load previous transaction ${txid}: ${lastError?.message ?? 'unavailable'}`);
}

async function hydratedPsbt(composed, { protocol, servers, fetch, rbf }) {
    const original = psbtHex(composed.psbt);
    const hex = protocol === 'counterparty' && rbf === true
        ? signalReplaceByFee(original)
        : original;
    const values = composed.inputs_values;
    const scripts = composed.lock_scripts;
    if (!Array.isArray(values) && !Array.isArray(scripts)) return hex;
    const raw = hexBytes(unsignedTransaction(hex));
    const transaction = parsedTransaction(raw);
    if (!Array.isArray(values) || !Array.isArray(scripts)
        || transaction.inputCount !== values.length
        || transaction.inputCount !== scripts.length) {
        throw new Error('PartyWallet compose input metadata is incomplete');
    }
    const globalMap = concatBytes(
        Uint8Array.of(1, 0),
        compactSizeBytes(raw.length),
        raw,
        Uint8Array.of(0),
    );
    const inputMaps = await Promise.all(values.map(async (value, index) => {
        const script = hexBytes(scripts[index]);
        let utxoEntry;
        if (protocol === 'counterparty' && script[0] === 0x76 && script[1] === 0xa9) {
            const previous = hexBytes(await previousTransaction(
                transaction.inputs[index].txid,
                servers,
                fetch,
            ));
            utxoEntry = concatBytes(
                Uint8Array.of(1, 0),
                compactSizeBytes(previous.length),
                previous,
            );
        } else {
            const previousOutput = concatBytes(u64(value), compactSizeBytes(script.length), script);
            utxoEntry = concatBytes(
                Uint8Array.of(1, 1),
                compactSizeBytes(previousOutput.length),
                previousOutput,
            );
        }
        return concatBytes(
            utxoEntry,
            Uint8Array.of(1, 3, 4, 1, 0, 0, 0, 0),
        );
    }));
    const outputMaps = Array.from({ length: transaction.outputCount }, () => Uint8Array.of(0));
    return bytesHex(concatBytes(hexBytes('70736274ff'), globalMap, ...inputMaps, ...outputMaps));
}

function decimalToAtomic(value, divisible) {
    const text = String(value ?? '').trim();
    const match = /^(\d+)(?:\.(\d+))?$/.exec(text);
    if (!match || text === '0') throw new TypeError('Send amount must be a positive decimal');
    const decimals = divisible ? 8 : 0;
    const fraction = match[2] ?? '';
    if (fraction.length > decimals || (!divisible && fraction.length > 0)) {
        throw new TypeError(`Send amount has more than ${decimals} decimal places`);
    }
    const atomic = BigInt(match[1]) * (10n ** BigInt(decimals))
        + BigInt((fraction || '').padEnd(decimals, '0') || '0');
    if (atomic <= 0n) throw new TypeError('Send amount must be positive');
    return atomic.toString();
}

function rowsOf(value) {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.result)) return value.result;
    if (Array.isArray(value?.data)) return value.data;
    return value && typeof value === 'object' ? [value] : [];
}

async function assetDivisible(query, protocol, asset, nativeAsset, protocolAsset) {
    if ([nativeAsset, protocolAsset].includes(asset.toUpperCase())) return true;
    const response = protocol === 'counterparty'
        ? await query.getAssetInfo(asset)
        : await query.getAssetInfo({ asset });
    const row = rowsOf(response)[0] ?? response;
    if (typeof row?.divisible !== 'boolean') {
        throw new Error(`PartyWallet could not determine divisibility for ${asset}`);
    }
    return row.divisible;
}

function feeParams(encoderOpts) {
    if (encoderOpts.fee !== undefined) return { exact_fee: encoderOpts.fee };
    if (encoderOpts.feePerKb === undefined) return {};
    const perVbyte = Number(encoderOpts.feePerKb) / 1000;
    if (!Number.isFinite(perVbyte) || perVbyte < 0) {
        throw new TypeError('feePerKb must be a non-negative number');
    }
    return { sat_per_vbyte: perVbyte };
}

function selectedInputs(protocol, utxos) {
    if (!Array.isArray(utxos) || utxos.length === 0) return {};
    if (protocol === 'counterparty') {
        const outpoints = utxos.map((utxo) => `${utxo.txid}:${utxo.vout}`);
        return { inputs_set: outpoints.join(',') };
    }
    return { custom_inputs: utxos };
}

function assertSupported(descriptor, action) {
    const capability = actionCapability(action);
    if (!capability || descriptor.capabilities?.[capability] !== true) {
        const error = new Error(`${descriptor.name} does not support ${action}`);
        error.code = 'PARTY_UNSUPPORTED';
        error.action = action;
        throw error;
    }
}

function resultRows(value) {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.result)) return value.result;
    if (Array.isArray(value?.data)) return value.data;
    const result = value?.result ?? value;
    return result && typeof result === 'object' ? [result] : [];
}

function approveRefusal(message, cause) {
    const refusal = new Error(message, cause ? { cause } : undefined);
    refusal.name = 'ApproveRefusalError';
    return refusal;
}

function composeRefusal(error, method) {
    const status = Number(error?.status);
    const counterpartyRefusal = error?.name === 'CounterpartyComposeError'
        && Number.isInteger(status) && status >= 400 && status < 500;
    const dogepartyRefusal = error?.name === 'DogepartyComposeError'
        && (!Number.isInteger(status) || status < 500);
    if (!counterpartyRefusal && !dogepartyRefusal) return error;
    const message = String(error.message || '').trim();
    if (!message) return error;
    if (dogepartyRefusal && method === 'sweep'
        && normalizeComposeErrorMessage(message) === 'list index out of range') {
        return approveRefusal(
            'address has no balances or asset ownerships to sweep',
            error,
        );
    }
    if (/\bno (?:spendable )?(?:utxos?|unspent (?:transaction )?outputs?)\b|\binsufficient doge\b/i.test(message)) {
        const ticker = counterpartyRefusal ? 'BTC' : 'DOGE';
        return approveRefusal(t(
            'party.compose.noFeeCoins',
            { ticker },
            'This address has no {ticker} to pay the network fee. Add {ticker} to it and try again.',
        ), error);
    }
    return approveRefusal(
        message,
        error,
    );
}

// PartyWallet fork seam: Normalize Counterparty's quoted OP_RETURN refusal across server versions.
function normalizeComposeErrorMessage(message) {
    return String(message ?? '')
        .replace(/[`'"\u2018\u2019\u201c\u201d]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

function isOpReturnOutputLimit(error) {
    return error?.name === 'CounterpartyComposeError'
        && error.status === 400
        && normalizeComposeErrorMessage(error.message)
            === normalizeComposeErrorMessage(OP_RETURN_OUTPUT_LIMIT_ERROR);
}

function confirmationRequest(action, request) {
    if (action !== 'BROADCAST') return request;
    return {
        ...request,
        fee_fraction: Math.round(Number(request.fee_fraction) * 100_000_000),
    };
}

export function createPartySendService({ config, query, customServer, broadcastServer, timeout, fetch }) {
    const servers = customServer ? [customServer] : config.defaultServers;
    const intents = new Map();
    const requestFetch = fetch ?? globalThis.fetch?.bind(globalThis);

    const counterpartyRead = async (path, label) => {
        let lastError;
        for (const server of servers) {
            try {
                // Time out with a controller (Chrome 102 has no AbortSignal.timeout).
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), timeout ?? 15_000);
                const response = await requestFetch(`${server.replace(/\/+$/, '')}${path}`, {
                    headers: { accept: 'application/json' },
                    signal: controller.signal,
                }).finally(() => clearTimeout(timer));
                const payload = await response.json();
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return payload;
            } catch (error) {
                lastError = error;
            }
        }
        throw new Error(`PartyWallet could not read ${label}: ${lastError?.message ?? 'unavailable'}`);
    };

    const loadFairminter = async (asset) => {
        const rows = resultRows(await counterpartyRead(
            `/v2/assets/${encodeURIComponent(asset)}/fairminters?status=open&verbose=true`,
            `fair minter ${asset}`,
        ));
        const open = rows.find((row) => String(row?.status || '').toLowerCase() === 'open');
        if (!open) throw approveRefusal(`${asset} does not have an open fair minter.`);
        return open;
    };
    const loadUtxoBalances = (outpoint) => counterpartyRead(
        `/v2/utxos/${encodeURIComponent(outpoint)}/balances?verbose=true`,
        `balances attached to ${outpoint}`,
    );

    const composeAction = async (action, options = {}) => {
        assertSupported(config.descriptor, action);
        const route = partyActionRoute(options.actionData);
        if (route.capabilityAction !== action) {
            throw new TypeError(`PartyWallet action route mismatch for ${action}`);
        }
        const params = options.actionData?.params ?? {};
        const source = options.sourceAddress;
        if (!source) throw new TypeError('PartyWallet compose source is required');
        const protocolSource = dogepartyAddress(source, config);
        let method = route.method;
        let actionParams;
        let confirmationData = null;
        let expectedOutputs = Array.isArray(options.customOutputs) ? options.customOutputs : [];
        if (action === 'send') {
            const destination = params.DESTINATION;
            const asset = String(params.TICK ?? '').trim();
            if (!destination || !asset) throw new TypeError('PartyWallet Send compose parameters are incomplete');
            const memo = partyMemo(params.MEMO, params.MEMO_IS_HEX, 'Send memo');
            const divisible = await assetDivisible(
                query,
                config.protocol,
                asset,
                config.nativeAsset,
                config.protocolAsset,
            );
            const quantity = decimalToAtomic(params.AMOUNT, divisible);
            const protocolDestination = dogepartyAddress(destination, config);
            const counterpartyDispense = config.protocol === 'counterparty'
                && options.dispenserBuy === true;
            if (counterpartyDispense) {
                method = 'dispense';
                actionParams = { dispenser: protocolDestination, quantity };
            } else {
                actionParams = {
                    destination: protocolDestination,
                    asset,
                    quantity,
                    ...(memo.memo ? { memo: memo.memo, memo_is_hex: memo.isHex } : {}),
                    ...(config.protocol === 'counterparty'
                        ? { use_enhanced_send: true, no_dispense: true }
                        : {}),
                };
            }
            if (asset.toUpperCase() === config.nativeAsset) {
                expectedOutputs = [{ address: dogecoinCoreAddress(destination, config), value: quantity }];
            }
        } else {
            const mappedActionData = method === 'mpma' || method === 'sweep'
                ? withoutMemoHexFields(options.actionData)
                : options.actionData;
            const mapped = await mapPartyActionRequest({
                actionData: mappedActionData,
                query,
                config,
                source: protocolSource,
                normalizeAddress: (value) => dogepartyAddress(value, config),
                ...(config.protocol === 'counterparty' ? { loadFairminter, loadUtxoBalances } : {}),
            });
            method = mapped.method;
            actionParams = mapped.params;
            if (method === 'mpma') {
                actionParams = { ...actionParams, ...mpmaMemoParams(params) };
            } else if (method === 'sweep') {
                const memo = partyMemo(params.MEMO, params.MEMO_IS_HEX, 'Sweep memo');
                actionParams = {
                    ...actionParams,
                    memo: memo.memo,
                    flags: actionParams.flags | (memo.isHex ? 4 : 0),
                };
            }
            confirmationData = mapped.confirmation ?? null;
            expectedOutputs = mapped.expectedOutputs ?? expectedOutputs;
        }
        const utxoScoped = config.protocol === 'counterparty'
            && (method === 'detach' || method === 'movetoutxo');
        const request = {
            ...(utxoScoped ? {} : { address: protocolSource, source: protocolSource }),
            ...actionParams,
            ...(options.change ? { change_address: dogepartyAddress(options.change, config) } : {}),
            ...feeParams(options),
            ...selectedInputs(config.protocol, options.utxos),
        };
        let composed;
        if (config.protocol === 'counterparty') {
            const composeClient = (encoding) => new CounterpartyComposeClient({
                network: config.network,
                servers,
                signer: {
                    kind: 'software',
                    publicKey: options.publicKey,
                    ...(encoding ? { encoding } : {}),
                },
                ...(fetch ? { fetch } : {}),
                ...(timeout ? { timeoutMs: timeout } : {}),
            });
            // Keep the upstream multisig choice for multi-sends and long broadcasts.
            const firstEncoding = (method === 'mpma'
                || (method === 'broadcast'
                    && new TextEncoder().encode(String(actionParams.text ?? '')).length > 52))
                ? 'multisig'
                : undefined;
            try {
                composed = await composeClient(firstEncoding)[method]({
                    ...request,
                    source: undefined,
                });
            } catch (error) {
                if (firstEncoding || !isOpReturnOutputLimit(error)) throw composeRefusal(error);
                // PartyWallet fork seam: Retry the server's normalized OP_RETURN size refusal once with multisig.
                try {
                    composed = await composeClient('multisig')[method]({
                        ...request,
                        source: undefined,
                    });
                } catch (retryError) {
                    throw composeRefusal(retryError);
                }
            }
        } else {
            const client = new DogepartyComposeClient({
                network: config.network,
                servers,
                signer: { kind: 'software', publicKey: options.publicKey },
                ...(fetch ? { fetch } : {}),
            });
            try {
                composed = await client[method](request);
            } catch (error) {
                throw composeRefusal(error, method);
            }
        }
        const psbt = await hydratedPsbt(composed, {
            protocol: config.protocol,
            servers,
            fetch: fetch ?? globalThis.fetch.bind(globalThis),
            rbf: options.rbf,
        });
        const psbtRawTransaction = unsignedTransaction(psbt);
        const psbtTransaction = parsedTransaction(psbtRawTransaction);
        assertComposeTransactionMatchesPsbt(composed, psbtTransaction);
        const carrier = partyCarrierPlan(
            psbtTransaction.outputs,
            config.protocol,
            { sourcePublicKey: options.publicKey },
        );
        const actionString = carrier?.actionString ?? null;
        let confirmation = config.protocol === 'counterparty'
            ? inspectPartyConfirmAction({
                actionData: options.actionData,
                request: confirmationRequest(options.actionData?.action, request),
                rawtransaction: psbtRawTransaction,
                transaction: psbtTransaction,
                network: config.networkKind === 'regtest' ? 'regtest' : config.network,
                protocol: config.protocol,
                confirmationData,
                expectedOutputs,
                nativeAsset: config.nativeAsset,
            })
            : null;
        if (config.protocol === 'dogeparty' && method === 'btcpay') {
            confirmation = inspectPartyConfirmAction({
                actionData: options.actionData,
                request,
                decodedAction: { type: 'btcpay', orderMatchId: request.order_match_id },
                confirmationData,
                expectedOutputs,
                nativeAsset: config.nativeAsset,
            });
        }
        if (config.protocol === 'dogeparty'
            && ['broadcast', 'dividend', 'issuance', 'dispenser'].includes(method)) {
            confirmation = inspectPartyConfirmAction({
                actionData: options.actionData,
                request: confirmationRequest(options.actionData?.action, request),
                rawtransaction: psbtRawTransaction,
                transaction: psbtTransaction,
                network: config.networkKind === 'regtest' ? 'regtest' : config.network,
                protocol: config.protocol,
                confirmationData,
                expectedOutputs,
                nativeAsset: config.nativeAsset,
            });
        }
        if (actionString) intents.set(actionString, { actionData: options.actionData, confirmation });
        else if (confirmation?.ok === false) {
            throw partyConfirmMismatchError(confirmation.reason);
        }
        return {
            psbt,
            actionString,
            encoding: carrier?.encoding ?? null,
            bareNativePayment: !actionString,
            carrierOutputs: carrier?.outputs ?? [],
            expectedOutputs,
            networkFeeSats: composed.btc_fee ?? composed.doge_fee ?? null,
            request,
            composed,
            verifiedOutputs: confirmation?.ok === true ? confirmation.verifiedOutputs : [],
            partyParsed: confirmation?.ok === true ? {
                ok: true,
                action: options.actionData.action,
                params: options.actionData.params,
                partyDecoded: confirmation.decoded,
            } : null,
        };
    };

    const broadcast = async (txHex, { source } = {}) => {
        let txid;
        if (config.protocol === 'counterparty') {
            const client = new CounterpartyBroadcastClient({
                network: config.network,
                servers,
                ...(fetch ? { fetch } : {}),
                ...(timeout ? { timeoutMs: timeout } : {}),
            });
            txid = await client.broadcast({ signedHex: txHex, spent: [], change: null });
        } else {
            const client = new DogepartyBroadcastClient({
                network: config.network,
                explorerUrls: config.networkKind === 'regtest' ? [] : [config.explorer],
                coreRpcUrls: broadcastServer ? [broadcastServer] : [],
                descriptorExplorer: false,
                ...(fetch ? { fetch } : {}),
                ...(timeout ? { timeoutMs: timeout } : {}),
            });
            txid = await client.broadcast({ signedHex: txHex, source, spent: [], change: null });
        }
        return { txid };
    };

    const decoder = {
        decodeActionStringFromPsbt(psbt) {
            const output = parsedTransaction(unsignedTransaction(psbt)).outputs
                .find(({ scriptPubKey }) => scriptPubKey?.[0] === 0x6a);
            const actionString = output ? bytesHex(output.scriptPubKey) : null;
            const confirmation = intents.get(actionString)?.confirmation;
            if (confirmation?.ok === false) {
                throw partyConfirmMismatchError(confirmation.reason);
            }
            return { ok: true, actionString, pushes: [] };
        },
        parse(actionString) {
            const intent = intents.get(actionString);
            if (!intent || intent.confirmation?.ok === false) return { ok: false };
            return {
                ok: true,
                action: intent.actionData.action,
                params: intent.actionData.params,
                partyDecoded: intent.confirmation?.decoded || null,
            };
        },
        describe(parsed) {
            return parsed?.ok ? (parsed.partyDecoded || {
                action: parsed.action,
                params: parsed.params,
                partyComposeValidated: true,
            }) : null;
        },
        rawDataMatches(_pushes, rawData) {
            return rawData === null || rawData === undefined;
        },
    };

    return Object.freeze({
        composeAction,
        composeSend: (options) => composeAction('send', options),
        protocolAddress: (value) => dogepartyAddress(value, config),
        broadcast,
        decoder,
    });
}

export async function composePartySendForConfirm({
    sdk, actionData, encoderOpts, source, dispenserBuy = actionData?.dispenserBuy === true,
}) {
    const route = partyActionRoute(actionData);
    const composed = await sdk.party.composeAction(route.capabilityAction, {
        actionData,
        sourceAddress: source,
        publicKey: encoderOpts.pubkey,
        change: encoderOpts.change ?? source,
        fee: encoderOpts.fee,
        feePerKb: encoderOpts.feePerKb,
        rbf: encoderOpts.rbf,
        utxos: encoderOpts.utxos,
        customOutputs: encoderOpts.customOutputs,
        dispenserBuy,
    });
    return {
        actionString: composed.actionString,
        approvedActionString: composed.actionString,
        action: composed.bareNativePayment ? null : actionData.action,
        version: null,
        bareNativePayment: composed.bareNativePayment,
        psbt: composed.psbt,
        encoding: composed.encoding,
        carrierScripts: [],
        quote: null,
        payFeeInNativeCoin: false,
        deferredFeeOutput: null,
        deferredOutputs: [],
        revealOpts: null,
        revealPsbt: null,
        envelope: null,
        oracleFeeQuote: null,
        adsPlan: { canSubmit: false },
        expectedOutputs: buildExpectedOutputs({
            customOutputs: composed.expectedOutputs,
            encoding: composed.encoding,
            carrierOutputs: composed.carrierOutputs,
        }),
        releaseEncoderInputs: undefined,
        encoderOpts,
        compression: null,
    };
}

export async function partyPrebuiltPsbtForSend({ opts, actionData, source, nativeOut }) {
    const sdk = typeof opts.sdkRegistry?.get === 'function'
        ? opts.sdkRegistry.get(opts.chainId)
        : null;
    if (sdk?.partyWallet !== true) return null;
    const encoderOpts = {
        pubkey: source.publicKey,
        change: opts.change || source.address,
        sourceAddress: source.address,
        ...(Array.isArray(opts.utxos) && opts.utxos.length > 0 ? { utxos: opts.utxos } : {}),
        ...(nativeOut ? { customOutputs: [nativeOut] } : {}),
        ...(opts.fee !== undefined && { fee: opts.fee }),
        ...(opts.feePerKb !== undefined && { feePerKb: opts.feePerKb }),
        ...(opts.rbf !== undefined && { rbf: opts.rbf }),
    };
    const composed = await composePartySendForConfirm({
        sdk,
        actionData,
        encoderOpts,
        source: source.address,
        dispenserBuy: opts.dispenserBuy === true || isDispenserBuySummary(opts.actionSummary),
    });
    return {
        psbtHex: composed.psbt,
        encoding: composed.encoding,
        actionString: composed.actionString,
        version: composed.version,
        deferredFeeOutput: null,
        deferredOutputs: [],
        revealOpts: null,
        revealPsbt: null,
        envelope: null,
        adsDonation: { included: false, fiat: null, currency: null },
        compression: null,
    };
}
