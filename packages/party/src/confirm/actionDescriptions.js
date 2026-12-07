// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { decodeCounterpartyTransaction } from '../../../protocol-counterparty/src/decoder/index.ts';
import { scriptAddress } from '../../../protocol-counterparty/src/decoder/address.ts';
import { decodeDogepartyTransaction } from '../../../protocol-dogeparty/src/decoder/index.ts';
import { scriptAddress as dogepartyScriptAddress } from '../../../protocol-dogeparty/src/decoder/address.ts';
import { addressScriptIdentity } from '../../../core/src/shared/utils/addressValidation.js';
import { PARTY_PRODUCT_NAME } from '../brand/english.js';

const NUMERIC_ASSET_MIN = 26n ** 12n + 1n;
const UINT64_MAX = (1n << 64n) - 1n;

const PARTY_CONFIRM_KINDS = Object.freeze({
    FAIRMINTER: 'tokenSettings',
    FAIRMINT: 'mint',
    ATTACH: 'tokenSettings',
    DETACH: 'review',
    MOVETOUTXO: 'review',
    BTCPAY: 'orderPayment',
    COINPAY: 'orderPayment',
    BROADCAST: 'broadcast',
});

const PROTOCOL_TYPES = Object.freeze({
    ISSUE: 'issuance',
    MINT: 'issuance',
    DISPENSER: 'dispenser',
    FAIRMINTER: 'fairminter',
    FAIRMINT: 'fairmint',
    ATTACH: 'attach',
    DETACH: 'detach',
    MOVETOUTXO: 'movetoutxo',
    BTCPAY: 'btcpay',
    COINPAY: 'btcpay',
    BROADCAST: 'broadcast',
    DIVIDEND: 'dividend',
});

function text(value) {
    return String(value ?? '').trim();
}

function comparable(value) {
    if (typeof value === 'bigint') return value.toString();
    if (typeof value === 'boolean') return value ? '1' : '0';
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    return text(value);
}

function detail(labelKey, label, value, valueKey) {
    return {
        label,
        labelKey,
        value,
        ...(valueKey ? { valueKey } : {}),
    };
}

function decimalFromAtomic(value, divisible) {
    const raw = comparable(value);
    if (!/^\d+$/.test(raw) || !divisible) return raw;
    const padded = raw.padStart(9, '0');
    const whole = padded.slice(0, -8);
    const fraction = padded.slice(-8).replace(/0+$/, '');
    return fraction ? `${whole}.${fraction}` : whole;
}

function rowAmount(row, field, divisible) {
    const normalized = text(row?.[`${field}_normalized`]);
    return normalized || decimalFromAtomic(row?.[field], divisible);
}

function rowAmountFrom(row, fields, divisible) {
    for (const field of fields) {
        const amount = rowAmount(row, field, divisible);
        if (amount !== '') return amount;
    }
    return '';
}

function decimalToAtomic(value, divisible) {
    const match = /^(\d+)(?:\.(\d+))?$/.exec(text(value));
    if (!match) return null;
    const decimals = divisible ? 8 : 0;
    let fraction = match[2] ?? '';
    if (fraction.length > decimals && /[1-9]/.test(fraction.slice(decimals))) return null;
    fraction = fraction.slice(0, decimals);
    return BigInt(match[1]) * (10n ** BigInt(decimals))
        + BigInt((fraction || '').padEnd(decimals, '0') || '0');
}

function rowAtomicFrom(row, fields, divisible) {
    for (const field of fields) {
        const raw = comparable(row?.[field]);
        if (/^\d+$/.test(raw)) return BigInt(raw);
        const normalized = decimalToAtomic(row?.[`${field}_normalized`], divisible);
        if (normalized !== null) return normalized;
    }
    return null;
}

function fairminterIsFree(fairminter) {
    return /^0+(?:\.0+)?$/.test(text(fairminter?.price ?? fairminter?.lot_price));
}

function fairmintQuantity(fairminter) {
    if (!fairminter) return '';
    const divisible = fairminter?.asset_info?.divisible === true
        || fairminter?.divisible === true
        || fairminter?.divisible === 1;
    const field = fairminterIsFree(fairminter) ? 'max_mint_per_tx' : 'quantity_by_price';
    return rowAmount(fairminter, field, divisible);
}

function fairmintTerms(fairminter, quantity) {
    if (!fairminter) return {};
    const divisible = fairminter?.asset_info?.divisible === true
        || fairminter?.divisible === true
        || fairminter?.divisible === 1;
    const priceUnit = rowAmountFrom(
        fairminter,
        ['quantity_by_price', 'lot_size'],
        divisible,
    );
    const maximum = rowAmount(fairminter, 'max_mint_per_tx', divisible);
    const priceAtomic = rowAtomicFrom(fairminter, ['price', 'lot_price'], true);
    const unitAtomic = rowAtomicFrom(
        fairminter,
        ['quantity_by_price', 'lot_size'],
        divisible,
    );
    const quantityAtomic = comparable(quantity);
    let cost = '';
    if (/^\d+$/.test(quantityAtomic) && priceAtomic !== null
        && unitAtomic !== null && unitAtomic > 0n) {
        const numerator = BigInt(quantityAtomic) * priceAtomic;
        if (numerator % unitAtomic === 0n) cost = decimalFromAtomic(numerator / unitAtomic, true);
    }
    return { priceUnit, maximum, cost };
}

function requireMatch(actual, expected, field) {
    if (comparable(actual) !== comparable(expected)) {
        throw new Error(`${field} differs from the composed transaction`);
    }
}

function addressesMatch(actual, expected) {
    const actualIdentity = addressScriptIdentity(actual);
    const expectedIdentity = addressScriptIdentity(expected);
    if (actualIdentity && expectedIdentity) return actualIdentity === expectedIdentity;
    return comparable(actual) === comparable(expected);
}

function requireAddressMatch(actual, expected, field) {
    if (!addressesMatch(actual, expected)) {
        throw new Error(`${field} differs from the composed transaction`);
    }
}

function enteredAddress(params, key, validated) {
    const entered = text(params?.[key]);
    return entered && addressesMatch(entered, validated) ? entered : validated;
}

function enteredAmount(params, key, validated, divisible) {
    const entered = text(params?.[key]);
    const atomic = decimalToAtomic(entered, divisible);
    return atomic !== null && comparable(atomic) === comparable(validated)
        ? entered
        : decimalFromAtomic(validated, divisible);
}

function dispenserDivisible(params, decoded, confirmationData) {
    if (typeof confirmationData?.divisible === 'boolean') return confirmationData.divisible;
    const entered = [
        ['GIVE_AMOUNT', decoded.giveQuantity],
        ['GIVE_ESCROW', decoded.escrowQuantity],
    ].filter(([key]) => text(params?.[key]));
    return [true, false].find((divisible) => entered.every(([key, atomic]) => (
        comparable(decimalToAtomic(params[key], divisible)) === comparable(atomic)
    ))) ?? false;
}

function requireOptionalMatch(actual, expected, field) {
    if (expected !== undefined && expected !== null && expected !== '') {
        requireMatch(actual, expected, field);
    }
}

function requireInput(transaction, outpoint) {
    const wanted = text(outpoint).toLowerCase();
    const input = (transaction?.inputs || [])
        .find((candidate) => `${text(candidate?.txid).toLowerCase()}:${candidate?.vout}` === wanted);
    if (!input) throw new Error('UTXO differs from the composed transaction inputs');
    return `${text(input.txid)}:${input.vout}`;
}

function outputAddress(output, network, protocol = 'counterparty') {
    if (text(output?.address)) return text(output.address);
    if (!output?.scriptPubKey) return null;
    return protocol === 'dogeparty'
        ? dogepartyScriptAddress(output.scriptPubKey, network)
        : scriptAddress(output.scriptPubKey, network);
}

function destinationOutput(transaction, destination, network) {
    return (transaction?.outputs || []).find((output) => (
        addressesMatch(outputAddress(output, network), destination)
    )) || null;
}

function firstAddressOutput(transaction, network, protocol) {
    return (transaction?.outputs || []).find((output) => (
        outputAddress(output, network, protocol) !== null
    )) || null;
}

function validateFairminter(decoded, request) {
    requireMatch(decoded.asset, request.asset, 'Asset');
    requireOptionalMatch(decoded.price, request.price ?? request.lot_price, 'Price');
    requireOptionalMatch(
        decoded.quantityByPrice,
        request.quantity_by_price ?? request.lot_size,
        'Quantity per mint',
    );
    requireOptionalMatch(decoded.maxMintPerTx, request.max_mint_per_tx, 'Maximum mint per transaction');
    requireOptionalMatch(decoded.maxMintPerAddress, request.max_mint_per_address, 'Maximum mint per address');
    requireOptionalMatch(decoded.hardCap, request.hard_cap, 'Hard cap');
    requireOptionalMatch(decoded.premintQuantity, request.premint_quantity, 'Premint quantity');
    requireOptionalMatch(decoded.startBlock, request.start_block, 'Start block');
    requireOptionalMatch(decoded.endBlock, request.end_block, 'End block');
    requireOptionalMatch(decoded.softCap, request.soft_cap, 'Soft cap');
    requireOptionalMatch(decoded.softCapDeadlineBlock, request.soft_cap_deadline_block, 'Soft cap deadline');
    requireOptionalMatch(decoded.poolQuantity, request.pool_quantity, 'Pool quantity');
    requireOptionalMatch(decoded.burnPayment, request.burn_payment, 'Burn payment option');
    requireOptionalMatch(decoded.lockDescription, request.lock_description, 'Description lock');
    requireOptionalMatch(decoded.lockQuantity, request.lock_quantity, 'Quantity lock');
    requireOptionalMatch(decoded.divisible, request.divisible, 'Divisibility');
}

function issuanceAsset(decoded) {
    return text(decoded.subassetLongname) || decoded.asset;
}

function isValidSubassetId(asset) {
    const match = /^A([1-9]\d*)$/.exec(text(asset));
    if (!match) return false;
    const assetId = BigInt(match[1]);
    return assetId >= NUMERIC_ASSET_MIN && assetId <= UINT64_MAX;
}

function validateIssuance(decoded, request, transaction, network, protocol) {
    const subassetLongname = text(decoded.subassetLongname);
    if (subassetLongname) {
        if (!isValidSubassetId(decoded.asset)) {
            throw new Error('Subasset numeric id differs from the composed transaction');
        }
        const requestedAsset = text(request.asset);
        const separator = requestedAsset.indexOf('.');
        if (separator > 0 && !subassetLongname.startsWith(`${requestedAsset.slice(0, separator)}.`)) {
            throw new Error('Subasset parent differs from the composed transaction');
        }
        requireMatch(subassetLongname, request.asset, 'Subasset long name');
    } else {
        requireMatch(decoded.asset, request.asset, 'Asset');
    }
    requireMatch(decoded.quantity, request.quantity, 'Quantity');
    requireMatch(decoded.divisible, request.divisible, 'Divisibility');
    requireOptionalMatch(decoded.lock, request.lock, 'Supply lock');
    requireOptionalMatch(decoded.reset, request.reset, 'Supply reset');
    requireOptionalMatch(decoded.description, request.description, 'Description');
    if (text(request.transfer_destination)) {
        requireAddressMatch(
            outputAddress(
                firstAddressOutput(transaction, network, protocol),
                network,
                protocol,
            ),
            request.transfer_destination,
            'Transfer destination',
        );
    }
}

function validateDispenser(decoded, request) {
    requireMatch(decoded.asset, request.asset, 'Asset');
    requireMatch(decoded.giveQuantity, request.give_quantity, 'Give quantity');
    requireMatch(decoded.escrowQuantity, request.escrow_quantity, 'Escrow quantity');
    requireMatch(decoded.mainchainRate, request.mainchainrate, 'Price');
    requireMatch(decoded.status, request.status, 'Status');
    requireAddressMatch(decoded.actionAddress, request.open_address ?? null, 'Open address');
    requireAddressMatch(decoded.oracleAddress, request.oracle_address ?? null, 'Oracle address');
    return {
        ...decoded,
        actionAddress: request.open_address ?? null,
        oracleAddress: request.oracle_address ?? null,
    };
}

function isOpReturn(output) {
    return output?.scriptPubKey instanceof Uint8Array && output.scriptPubKey[0] === 0x6a;
}

function validateAttach(decoded, request, transaction, network) {
    requireMatch(decoded.asset, request.asset, 'Asset');
    requireMatch(decoded.quantity, request.quantity, 'Quantity');
    const outputs = transaction?.outputs || [];
    const outputIndex = decoded.destinationVout ?? outputs.findIndex((output) => !isOpReturn(output));
    requireOptionalMatch(outputIndex, request.destination_vout, 'Destination output');
    const output = outputs[outputIndex];
    if (!output) throw new Error('Destination output is missing from the composed transaction');
    if (isOpReturn(output) || outputAddress(output, network) === null) {
        throw new Error('The attach destination is a data output and cannot hold attached assets.');
    }
    requireOptionalMatch(output.value, request.utxo_value, 'Destination output value');
    return outputIndex;
}

function validateDetach(decoded, request, transaction) {
    const source = requireInput(transaction, request.utxo);
    requireAddressMatch(decoded.destination, request.destination ?? null, 'Destination address');
    return { ...decoded, source, destination: request.destination ?? null };
}

function validateMoveToUtxo(decoded, request, transaction, network) {
    const source = requireInput(transaction, request.utxo);
    requireMatch(decoded.source, request.utxo, 'UTXO');
    const outputs = transaction?.outputs || [];
    const indexedOutput = Number.isSafeInteger(decoded.destinationVout)
        ? outputs[decoded.destinationVout]
        : null;
    const indexedDestination = outputAddress(indexedOutput, network);
    const decodedDestination = text(decoded.destination);
    if (indexedOutput && !indexedDestination) {
        throw new Error('Destination output does not pay an address');
    }
    if (decodedDestination && indexedDestination) {
        requireAddressMatch(decodedDestination, indexedDestination, 'Destination output');
    }
    const verifiedDestination = indexedDestination || decodedDestination;
    requireAddressMatch(verifiedDestination, request.destination, 'Destination address');
    const output = indexedOutput || destinationOutput(transaction, verifiedDestination, network);
    if (!output) throw new Error('Destination differs from the composed transaction outputs');
    requireOptionalMatch(output.value, request.utxo_value, 'Destination output value');
    return {
        described: { ...decoded, source, destination: verifiedDestination },
        verifiedOutput: { address: verifiedDestination, value: output.value },
    };
}

function validateCoinpay(decoded, request) {
    const decodedId = text(decoded.orderMatchId).replace('_', '');
    const requestedId = text(request.order_match_id).replace('_', '');
    requireMatch(decodedId, requestedId, 'Order match');
}

function validateDividend(decoded, request) {
    requireMatch(decoded.asset, request.asset, 'Holder token');
    requireMatch(decoded.dividendAsset, request.dividend_asset, 'Dividend token');
    requireMatch(decoded.quantityPerUnit, request.quantity_per_unit, 'Per-unit amount');
}

function fairminterDescription(actionData, decoded) {
    const params = actionData.params || {};
    const asset = text(params.TICK) || decoded.asset;
    const divisible = decoded.divisible === true;
    const locks = [
        decoded.lockDescription ? 'Description' : '',
        decoded.lockQuantity ? 'Quantity' : '',
    ].filter(Boolean);
    return {
        summary: `Create fair minter for ${asset}`,
        details: [
            { label: 'Token', value: asset },
            { label: 'Price', value: `${decimalFromAtomic(decoded.price, true)} XCP` },
            {
                label: 'Price unit',
                value: `${decimalFromAtomic(decoded.quantityByPrice, divisible)} ${asset}`,
            },
            {
                label: 'Maximum per transaction',
                value: `${decimalFromAtomic(decoded.maxMintPerTx, divisible)} ${asset}`,
            },
            { label: 'Hard cap', value: `${decimalFromAtomic(decoded.hardCap, divisible)} ${asset}` },
            ...(decoded.softCap > 0n
                ? [{ label: 'Soft cap', value: `${decimalFromAtomic(decoded.softCap, divisible)} ${asset}` }]
                : []),
            { label: 'Start block', value: text(params.START_BLOCK) || comparable(decoded.startBlock) },
            { label: 'End block', value: text(params.END_BLOCK) || comparable(decoded.endBlock) },
            { label: 'Lock options', value: locks.length > 0 ? locks.join(', ') : 'None' },
        ],
    };
}

function detachBalances(confirmationData) {
    return (confirmationData?.balances || []).flatMap((row) => {
        const asset = text(row?.asset ?? row?.asset_info?.asset);
        const divisible = row?.asset_info?.divisible === true
            || row?.divisible === true
            || row?.divisible === 1;
        const quantity = rowAmount(row, 'quantity', divisible);
        return asset && quantity ? [`${quantity} ${asset}`] : [];
    });
}

function descriptionFor(actionData, decoded, request, confirmationData, expectedOutputs, nativeAsset) {
    const action = text(actionData?.action).toUpperCase();
    const params = actionData?.params || {};
    if (action === 'ISSUE' || action === 'MINT') {
        const asset = issuanceAsset(decoded);
        return {
            summary: `${action === 'MINT' ? 'Mint' : 'Issue'} ${asset}`,
            details: [
                { label: 'Token', value: asset },
                {
                    label: 'Quantity',
                    value: decimalFromAtomic(decoded.quantity, decoded.divisible === true),
                },
                ...(request.transfer_destination
                    ? [{
                        label: 'New owner',
                        value: enteredAddress(
                            params,
                            'TRANSFER',
                            request.transfer_destination,
                        ),
                    }]
                    : []),
            ],
        };
    }
    if (action === 'DISPENSER') {
        const divisible = dispenserDivisible(params, decoded, confirmationData);
        return {
            summary: `Open dispenser for ${decoded.asset}`,
            details: [
                detail('party.confirm.token', 'Token', decoded.asset),
                detail(
                    'party.confirm.givePerFill',
                    'Give per fill',
                    enteredAmount(params, 'GIVE_AMOUNT', decoded.giveQuantity, divisible),
                ),
                detail(
                    'party.confirm.escrowQuantity',
                    'Escrow quantity',
                    enteredAmount(params, 'GIVE_ESCROW', decoded.escrowQuantity, divisible),
                ),
                ...(!decoded.oracleAddress
                    ? [detail(
                        'party.confirm.price',
                        'Price',
                        `${enteredAmount(params, 'GET_AMOUNT', decoded.mainchainRate, true)} ${nativeAsset}`,
                    )]
                    : []),
                ...(decoded.oracleAddress
                    ? [{
                        label: 'Oracle',
                        value: enteredAddress(params, 'ORACLE_ADDRESS', decoded.oracleAddress),
                    }]
                    : []),
            ],
        };
    }
    if (action === 'FAIRMINTER') return fairminterDescription(actionData, decoded);
    if (action === 'FAIRMINT') {
        const asset = text(params.TICK) || decoded.asset;
        const minter = confirmationData?.fairminter;
        const minterQuantity = fairmintQuantity(minter);
        const quantity = (fairminterIsFree(minter) ? minterQuantity : text(params.AMOUNT))
            || minterQuantity
            || comparable(decoded.quantity);
        const terms = fairmintTerms(minter, request.quantity);
        return {
            summary: `Fair mint ${asset}`,
            details: [
                { label: 'Token', value: asset },
                { label: 'Quantity', value: quantity },
                ...(terms.priceUnit
                    ? [{ label: 'Price unit', value: `${terms.priceUnit} ${asset}` }]
                    : []),
                ...(terms.maximum
                    ? [{ label: 'Maximum per transaction', value: `${terms.maximum} ${asset}` }]
                    : []),
                ...(terms.cost ? [{ label: 'Cost', value: `${terms.cost} XCP` }] : []),
            ],
        };
    }
    if (action === 'BROADCAST') {
        return {
            summary: 'Broadcast a message',
            details: [
                { label: 'Message', value: decoded.text },
                ...(decoded.value !== undefined && decoded.value !== null
                    ? [{ label: 'Value', value: comparable(decoded.value) }]
                    : []),
                ...(decoded.feeFraction !== undefined && decoded.feeFraction !== null
                    ? [{ label: 'Fee fraction', value: decimalFromAtomic(decoded.feeFraction, true) }]
                    : []),
            ],
        };
    }
    if (action === 'DIVIDEND') {
        const amount = text(params.AMOUNT) || comparable(decoded.quantityPerUnit);
        return {
            summary: `Pay dividend ${amount} ${decoded.dividendAsset}`,
            details: [
                detail('party.confirm.holdersOf', 'Holders of', decoded.asset),
                { label: 'Receive', value: decoded.dividendAsset },
                { label: 'Per-unit amount', value: amount },
            ],
        };
    }
    if (action === 'ATTACH') {
        const asset = text(params.TICK) || decoded.asset;
        const quantity = text(params.AMOUNT) || comparable(decoded.quantity);
        return {
            summary: `Attach ${quantity} ${asset} to a UTXO`,
            details: [
                detail('party.confirm.token', 'Token', asset),
                detail('party.confirm.quantity', 'Quantity', quantity),
                detail(
                    'party.confirm.destinationOutput',
                    'Destination output',
                    comparable(decoded.destinationVout ?? 0),
                ),
            ],
        };
    }
    if (action === 'DETACH') {
        const balances = detachBalances(confirmationData);
        return {
            summary: balances.length === 1
                ? `Detach ${balances[0]} from a UTXO`
                : 'Detach assets from a UTXO',
            details: [
                ...(balances.length > 0
                    ? [detail('party.confirm.assets', 'Assets', balances.join(', '))]
                    : []),
                detail('party.confirm.outpoint', 'Outpoint', decoded.source),
                detail(
                    'party.confirm.destinationAddress',
                    'Destination address',
                    enteredAddress(params, 'DESTINATION', decoded.destination)
                        || 'Returns to owning address',
                    decoded.destination ? null : 'party.confirm.returnsToOwningAddress',
                ),
            ],
        };
    }
    if (action === 'BTCPAY' || action === 'COINPAY') {
        const output = expectedOutputs?.[0];
        const amount = decimalFromAtomic(output?.value, true);
        const payee = text(output?.address);
        const payment = amount && nativeAsset ? `${amount} ${nativeAsset}` : amount;
        return {
            summary: payment && payee ? `Pay ${payment} to ${payee}` : 'Pay an order match',
            details: [
                ...(payment ? [{ label: 'Amount', value: payment }] : []),
                ...(payee ? [{ label: 'Payee', value: payee }] : []),
            ],
        };
    }
    return {
        summary: 'Move attached assets to a UTXO',
        details: [
            detail('party.confirm.outpoint', 'Outpoint', decoded.source),
            detail(
                'party.confirm.destinationAddress',
                'Destination address',
                enteredAddress(params, 'DESTINATION', decoded.destination),
            ),
        ],
    };
}

/** Return the existing confirm kind used to present one PartyWallet protocol action. */
export function partyConfirmKind(actionName) {
    return PARTY_CONFIRM_KINDS[text(actionName).toUpperCase()] || null;
}

/** Decode and compare the returned transaction before describing what it will do. */
export function inspectPartyConfirmAction({
    actionData,
    request,
    rawtransaction = '',
    transaction,
    network = 'mainnet',
    protocol = 'counterparty',
    decodedAction,
    confirmationData,
    expectedOutputs,
    nativeAsset = 'BTC',
}) {
    const action = text(actionData?.action).toUpperCase();
    const expectedType = PROTOCOL_TYPES[action];
    if (!expectedType) return null;
    try {
        const decoded = decodedAction || (protocol === 'dogeparty'
            ? decodeDogepartyTransaction(rawtransaction, { network })
            : decodeCounterpartyTransaction(rawtransaction, {
                network,
                ...(action === 'MOVETOUTXO' ? { utxoSource: request.utxo } : {}),
            }));
        requireMatch(decoded.type, expectedType, 'Protocol action');
        let described = decoded;
        let verifiedOutputs = [];
        if (action === 'ISSUE' || action === 'MINT') {
            validateIssuance(decoded, request, transaction, network, protocol);
        }
        else if (action === 'DISPENSER') described = validateDispenser(decoded, request);
        else if (action === 'FAIRMINTER') validateFairminter(decoded, request);
        else if (action === 'FAIRMINT') {
            requireMatch(decoded.asset, request.asset, 'Asset');
            requireOptionalMatch(decoded.quantity, request.quantity, 'Quantity');
        } else if (action === 'BROADCAST') {
            requireMatch(decoded.timestamp, request.timestamp, 'Timestamp');
            requireMatch(decoded.value, request.value, 'Value');
            requireMatch(decoded.feeFraction, request.fee_fraction, 'Fee fraction');
            requireMatch(decoded.text, request.text, 'Message');
        } else if (action === 'DIVIDEND') {
            validateDividend(decoded, request);
        } else if (action === 'ATTACH') {
            described = {
                ...decoded,
                destinationVout: validateAttach(decoded, request, transaction, network),
            };
        } else if (action === 'DETACH') {
            described = validateDetach(decoded, request, transaction);
        }
        else if (action === 'BTCPAY' || action === 'COINPAY') validateCoinpay(decoded, request);
        else {
            const move = validateMoveToUtxo(decoded, request, transaction, network);
            described = move.described;
            verifiedOutputs = [move.verifiedOutput];
        }
        return {
            ok: true,
            decoded: {
                ...descriptionFor(
                    actionData,
                    described,
                    request,
                    confirmationData,
                    expectedOutputs,
                    nativeAsset,
                ),
                partyComposeValidated: true,
            },
            verifiedOutputs,
        };
    } catch (error) {
        return {
            ok: false,
            reason: error instanceof Error ? error.message : 'Protocol data could not be compared',
        };
    }
}

/** Raise the same branded refusal wherever the existing tamper check reads the PSBT. */
export function partyConfirmMismatchError(reason = '') {
    const attachDataOutput = text(reason)
        === 'The attach destination is a data output and cannot hold attached assets.';
    const error = new Error(attachDataOutput
        ? text(reason)
        : `${PARTY_PRODUCT_NAME} refused the transaction because its protocol data does not match the action you entered.`);
    if (attachDataOutput) error.name = 'ApproveRefusalError';
    error.code = 'PARTY_CONFIRM_MISMATCH';
    error.detail = text(reason);
    return error;
}

/** Use protocol compose validation only when no later preflight report exists. */
export function withPartyComposeValidationReport(report, composed) {
    if (composed?.decoded?.partyComposeValidated !== true) return report;
    if (report?.verdict === 'fail' || report?.verdict === 'warn'
        || report?.findings?.some((finding) => (
            finding?.severity === 'error' || finding?.severity === 'warning'
        ))) return report;
    return {
        ...(report || {}),
        verdict: 'pass',
        restricted: false,
        findings: [{
            code: 'DRYRUN_VALID',
            severity: 'info',
            source: 'dryrun',
            message: `${PARTY_PRODUCT_NAME}'s protocol compose server validated this transaction.`,
            data: {},
        }],
        unverified: [],
    };
}
