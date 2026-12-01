// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { buildExpectedOutputs } from '../../../core/src/flows/confirmChecks.js';

const MAX_ORDER_EXPIRATION = 8064;
const DEFAULT_ORDER_EXPIRATION = MAX_ORDER_EXPIRATION;

function partyUnsupported(action, message) {
    const error = new Error(message);
    error.code = 'PARTY_UNSUPPORTED';
    error.action = action;
    return error;
}

function requireText(value, label) {
    const text = String(value ?? '').trim();
    if (!text) throw new TypeError(`${label} is required`);
    return text;
}

function enabled(value) {
    return value === true || value === 1 || value === '1';
}

function rowsOf(value) {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.result)) return value.result;
    if (Array.isArray(value?.data)) return value.data;
    return value && typeof value === 'object' ? [value] : [];
}

function rowIdentity(row) {
    return [
        row?.action_index,
        row?.event_index,
        row?.tx_index,
        row?.tx_hash,
        row?.offer_hash,
    ].filter((value) => value !== undefined && value !== null).map(String);
}

function assertOnly(params, allowed, action) {
    const accepted = new Set(['VERSION', ...allowed]);
    const unsupported = Object.keys(params).filter((key) => (
        params[key] !== undefined && params[key] !== '' && !accepted.has(key)
    ));
    if (unsupported.length > 0) {
        throw partyUnsupported(action, `PartyWallet cannot map ${action} fields: ${unsupported.join(', ')}`);
    }
}

function parseDecimal(value, label, { divisible, allowZero = false }) {
    const text = String(value ?? '').trim();
    const match = /^(\d+)(?:\.(\d+))?$/.exec(text);
    if (!match) throw new TypeError(`${label} must be a non-negative decimal`);
    const decimals = divisible ? 8 : 0;
    const fraction = match[2] ?? '';
    if (fraction.length > decimals || (!divisible && fraction.length > 0)) {
        throw new TypeError(`${label} has more than ${decimals} decimal places`);
    }
    const atomic = BigInt(match[1]) * (10n ** BigInt(decimals))
        + BigInt((fraction || '').padEnd(decimals, '0') || '0');
    if (atomic < 0n || (!allowZero && atomic === 0n)) {
        throw new TypeError(`${label} must be ${allowZero ? 'non-negative' : 'positive'}`);
    }
    return atomic;
}

async function assetDivisible(query, config, asset) {
    if ([config.nativeAsset, config.protocolAsset].includes(asset.toUpperCase())) return true;
    const response = config.protocol === 'counterparty'
        ? await query.getAssetInfo(asset)
        : await query.getAssetInfo({ asset });
    const row = rowsOf(response)[0] ?? response;
    if (typeof row?.divisible === 'boolean') return row.divisible;
    if (row?.divisible === 0 || row?.divisible === 1) return row.divisible === 1;
    throw new Error(`PartyWallet could not determine divisibility for ${asset}`);
}

async function atomicAsset(query, config, asset, value, label, options = {}) {
    return parseDecimal(value, label, {
        divisible: options.divisible ?? await assetDivisible(query, config, asset),
        allowZero: options.allowZero,
    });
}

function normalizedAddress(value, normalizeAddress) {
    return normalizeAddress(requireText(value, 'Address'));
}

function issueLock(params, action) {
    const supplyLocks = ['LOCK_MAX_SUPPLY', 'LOCK_MAX_MINT', 'LOCK_MINT', 'LOCK_MINT_SUPPLY'];
    const otherLocks = Object.keys(params).filter((key) => (
        key.startsWith('LOCK_') && !supplyLocks.includes(key) && enabled(params[key])
    ));
    if (otherLocks.length > 0) {
        throw partyUnsupported(action, `PartyWallet cannot map ${action} fields: ${otherLocks.join(', ')}`);
    }
    return supplyLocks.some((key) => enabled(params[key]));
}

async function issuanceRequest({ actionData, query, config, source, normalizeAddress }) {
    const params = actionData.params ?? {};
    const action = actionData.action;
    const asset = requireText(params.TICK, `${action} token`);
    if (action === 'MINT') {
        assertOnly(params, ['TICK', 'AMOUNT', 'DESTINATION'], action);
        if (params.DESTINATION
            && normalizedAddress(params.DESTINATION, normalizeAddress) !== source) {
            throw partyUnsupported(action, 'Counterparty-style issuance credits the source address only');
        }
        return {
            method: 'issuance',
            params: {
                asset,
                quantity: await atomicAsset(query, config, asset, params.AMOUNT, 'Mint amount'),
                divisible: await assetDivisible(query, config, asset),
            },
        };
    }

    const version = String(params.VERSION ?? '0');
    if (version === '1') {
        assertOnly(params, ['TICK', 'DESCRIPTION'], action);
        return {
            method: 'issuance',
            params: {
                asset,
                quantity: 0n,
                divisible: await assetDivisible(query, config, asset),
                description: String(params.DESCRIPTION ?? ''),
            },
        };
    }
    if (version === '2') {
        assertOnly(params, ['TICK', 'MINT_SUPPLY'], action);
        return {
            method: 'issuance',
            params: {
                asset,
                quantity: await atomicAsset(
                    query, config, asset, params.MINT_SUPPLY ?? '0', 'Mint amount', { allowZero: true },
                ),
                divisible: await assetDivisible(query, config, asset),
            },
        };
    }
    if (version === '3') {
        assertOnly(params, [
            'TICK', 'LOCK_MAX_SUPPLY', 'LOCK_MINT', 'LOCK_MINT_SUPPLY',
            'LOCK_DESCRIPTION', 'LOCK_MAX_MINT', 'LOCK_SLEEP', 'LOCK_CALLBACK',
        ], action);
        if (!issueLock(params, action)) {
            throw partyUnsupported(action, 'The selected ISSUE locks have no protocol issuance equivalent');
        }
        return {
            method: 'issuance',
            params: {
                asset,
                quantity: 0n,
                divisible: await assetDivisible(query, config, asset),
                lock: true,
            },
        };
    }
    if (version !== '0') {
        throw partyUnsupported(action, `PartyWallet does not support ISSUE version ${version}`);
    }

    assertOnly(params, [
        'TICK', 'DECIMALS', 'MAX_SUPPLY', 'MINT_SUPPLY', 'DESCRIPTION', 'TRANSFER',
        'LOCK_MAX_SUPPLY', 'LOCK_MINT', 'LOCK_MINT_SUPPLY', 'LOCK_DESCRIPTION',
        'LOCK_MAX_MINT', 'LOCK_SLEEP', 'LOCK_CALLBACK',
    ], action);
    const divisible = params.DECIMALS !== undefined
        ? String(params.DECIMALS) !== '0'
        : await assetDivisible(query, config, asset);
    const quantityText = params.MINT_SUPPLY ?? params.MAX_SUPPLY ?? '0';
    if (params.MAX_SUPPLY !== undefined && params.MINT_SUPPLY !== undefined
        && String(params.MAX_SUPPLY) !== String(params.MINT_SUPPLY)) {
        throw partyUnsupported(action, 'Protocol issuance cannot enforce a separate future maximum supply');
    }
    return {
        method: 'issuance',
        params: {
            asset,
            quantity: parseDecimal(quantityText, 'Issuance quantity', { divisible, allowZero: true }),
            divisible,
            lock: issueLock(params, action),
            ...(params.DESCRIPTION !== undefined ? { description: String(params.DESCRIPTION) } : {}),
            ...(params.TRANSFER
                ? { transfer_destination: normalizedAddress(params.TRANSFER, normalizeAddress) }
                : {}),
        },
    };
}

async function destroyRequest({ actionData, query, config }) {
    const params = actionData.params ?? {};
    assertOnly(params, ['TICK', 'AMOUNT', 'TAG'], actionData.action);
    const asset = requireText(params.TICK, 'Destroy token');
    return {
        method: 'destroy',
        params: {
            asset,
            quantity: await atomicAsset(query, config, asset, params.AMOUNT, 'Destroy amount'),
            tag: String(params.TAG ?? ''),
        },
    };
}

function broadcastRequest({ actionData, now }) {
    const params = actionData.params ?? {};
    assertOnly(params, ['MESSAGE'], actionData.action);
    return {
        method: 'broadcast',
        params: {
            timestamp: Math.floor(now / 1000),
            value: -1,
            fee_fraction: 0,
            text: requireText(params.MESSAGE, 'Broadcast message'),
        },
    };
}

async function dividendRequest({ actionData, query, config }) {
    const params = actionData.params ?? {};
    assertOnly(params, ['TICK', 'DIVIDEND_TICK', 'AMOUNT', 'MEMO'], actionData.action);
    if (params.MEMO) {
        throw partyUnsupported(actionData.action, 'Protocol dividends do not carry a memo');
    }
    const dividendAsset = requireText(params.DIVIDEND_TICK, 'Dividend token');
    return {
        method: 'dividend',
        params: {
            asset: requireText(params.TICK, 'Holder token'),
            dividend_asset: dividendAsset,
            quantity_per_unit: await atomicAsset(
                query, config, dividendAsset, params.AMOUNT, 'Dividend amount',
            ),
        },
    };
}

function sweepRequest({ actionData, normalizeAddress }) {
    const params = actionData.params ?? {};
    assertOnly(params, [
        'DESTINATION', 'BALANCES', 'OWNERSHIPS', 'ORDERS', 'SWAPS', 'DISPENSERS', 'MEMO',
    ], actionData.action);
    if (enabled(params.ORDERS) || enabled(params.SWAPS) || enabled(params.DISPENSERS)) {
        throw partyUnsupported(actionData.action, 'Protocol sweep supports balances and ownership only');
    }
    const flags = (enabled(params.BALANCES) ? 1 : 0) | (enabled(params.OWNERSHIPS) ? 2 : 0);
    if (flags === 0) throw new TypeError('Sweep must select balances or ownership');
    return {
        method: 'sweep',
        params: {
            destination: normalizedAddress(params.DESTINATION, normalizeAddress),
            flags,
            memo: String(params.MEMO ?? ''),
        },
    };
}

function sideAsset(params, side, config) {
    const tick = String(params[`${side}_TICK`] ?? '').trim();
    return tick || config.nativeAsset;
}

function orderExpiration(value, now, config, action) {
    if (value === undefined || value === '') return DEFAULT_ORDER_EXPIRATION;
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) throw new TypeError('Order expiration is invalid');
    const blockSeconds = config.protocol === 'counterparty' ? 600 : 60;
    const blocks = parsed > MAX_ORDER_EXPIRATION
        ? Math.ceil((parsed - Math.floor(now / 1000)) / blockSeconds)
        : parsed;
    if (blocks < 1 || blocks > MAX_ORDER_EXPIRATION) {
        throw partyUnsupported(action, 'Order expiration is outside the protocol limit');
    }
    return blocks;
}

async function resolveOrderHash(query, source, reference, action) {
    if (/^[0-9a-f]{64}$/i.test(reference)) return reference;
    const rows = rowsOf(await query.getOrders({ address: source }));
    const row = rows.find((candidate) => rowIdentity(candidate).includes(reference));
    const hash = row?.tx_hash ?? row?.offer_hash;
    if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/i.test(hash)) {
        throw partyUnsupported(action, `PartyWallet could not resolve order ${reference}`);
    }
    return hash;
}

async function orderRequest({ actionData, query, config, source, now }) {
    const params = actionData.params ?? {};
    const version = String(params.VERSION ?? '0');
    if (version === '1') {
        assertOnly(params, ['ORDER_ACTION_INDEX', 'OFFER_HASH', 'MEMO'], actionData.action);
        if (params.MEMO) throw partyUnsupported(actionData.action, 'Protocol cancels do not carry a memo');
        const reference = requireText(params.OFFER_HASH ?? params.ORDER_ACTION_INDEX, 'Order reference');
        return {
            method: 'cancel',
            params: { offer_hash: await resolveOrderHash(query, source, reference, actionData.action) },
        };
    }
    if (version !== '0') {
        throw partyUnsupported(actionData.action, `PartyWallet does not support ORDER version ${version}`);
    }
    assertOnly(params, [
        'GIVE_COIN', 'GIVE_TICK', 'GIVE_AMOUNT', 'GET_COIN', 'GET_TICK', 'GET_AMOUNT',
        'EXPIRATION',
    ], actionData.action);
    if (enabled(params.GIVE_OWNERSHIP) || enabled(params.GET_OWNERSHIP)) {
        throw partyUnsupported(actionData.action, 'Protocol orders do not trade asset ownership');
    }
    const giveAsset = sideAsset(params, 'GIVE', config);
    const getAsset = sideAsset(params, 'GET', config);
    return {
        method: 'order',
        params: {
            give_asset: giveAsset,
            give_quantity: await atomicAsset(query, config, giveAsset, params.GIVE_AMOUNT, 'Give amount'),
            get_asset: getAsset,
            get_quantity: await atomicAsset(query, config, getAsset, params.GET_AMOUNT, 'Get amount'),
            expiration: orderExpiration(params.EXPIRATION, now, config, actionData.action),
            fee_required: 0n,
        },
    };
}

async function resolveDispenser(query, source, reference, action) {
    const rows = rowsOf(await query.getDispensers({ address: source, status: 'open' }));
    const row = rows.find((candidate) => rowIdentity(candidate).includes(reference));
    if (!row) throw partyUnsupported(action, `PartyWallet could not resolve dispenser ${reference}`);
    const asset = row.asset ?? row.give_asset ?? row.give_tick;
    if (typeof asset !== 'string' || !asset) {
        throw partyUnsupported(action, `PartyWallet dispenser ${reference} has no asset`);
    }
    return { asset, openAddress: row.open_address ?? row.destination ?? row.address };
}

async function dispenserRequest({ actionData, query, config, source, normalizeAddress }) {
    const params = actionData.params ?? {};
    const version = String(params.VERSION ?? '0');
    if (version === '1') {
        assertOnly(params, ['DISPENSER_ACTION_INDEX'], actionData.action);
        const reference = requireText(params.DISPENSER_ACTION_INDEX, 'Dispenser reference');
        const dispenser = await resolveDispenser(query, source, reference, actionData.action);
        return {
            method: 'dispenser',
            params: {
                asset: dispenser.asset,
                give_quantity: 0n,
                escrow_quantity: 0n,
                mainchainrate: 0n,
                status: 10,
                ...(dispenser.openAddress && dispenser.openAddress !== source
                    ? { open_address: normalizedAddress(dispenser.openAddress, normalizeAddress) }
                    : {}),
            },
        };
    }
    if (version !== '0') {
        throw partyUnsupported(actionData.action, `PartyWallet does not support DISPENSER version ${version}`);
    }
    assertOnly(params, [
        'GIVE_COIN', 'GIVE_TICK', 'GIVE_AMOUNT', 'GIVE_ESCROW', 'GET_COIN', 'GET_TICK',
        'GET_AMOUNT', 'GET_ADDRESS', 'ORACLE_ADDRESS',
    ], actionData.action);
    if (String(params.GET_TICK ?? '').trim()) {
        throw partyUnsupported(actionData.action, 'Protocol dispensers accept native coin payments only');
    }
    const asset = requireText(params.GIVE_TICK, 'Dispenser token');
    const requestedOpenAddress = params.GET_ADDRESS
        ? normalizedAddress(params.GET_ADDRESS, normalizeAddress)
        : null;
    const openAddress = requestedOpenAddress !== source ? requestedOpenAddress : null;
    if (config.protocol === 'counterparty' && openAddress) {
        throw partyUnsupported(
            actionData.action,
            'Counterparty requires the dispenser address to match the source address',
        );
    }
    return {
        method: 'dispenser',
        params: {
            asset,
            give_quantity: await atomicAsset(query, config, asset, params.GIVE_AMOUNT, 'Give amount'),
            escrow_quantity: await atomicAsset(query, config, asset, params.GIVE_ESCROW, 'Escrow amount'),
            mainchainrate: await atomicAsset(
                query, config, config.nativeAsset, params.GET_AMOUNT, 'Dispenser price', { divisible: true },
            ),
            status: openAddress ? 1 : 0,
            ...(openAddress ? { open_address: openAddress } : {}),
            ...(params.ORACLE_ADDRESS
                ? { oracle_address: normalizedAddress(params.ORACLE_ADDRESS, normalizeAddress) }
                : {}),
        },
    };
}

async function dispenseRequest({ actionData, config, normalizeAddress }) {
    const params = actionData.params ?? {};
    assertOnly(params, ['DISPENSER', 'DESTINATION', 'QUANTITY', 'AMOUNT'], actionData.action);
    return {
        method: 'dispense',
        params: {
            dispenser: normalizedAddress(
                params.DISPENSER ?? params.DESTINATION,
                normalizeAddress,
            ),
            quantity: parseDecimal(params.QUANTITY ?? params.AMOUNT, 'Dispense amount', {
                divisible: true,
            }),
        },
    };
}

export function partyActionRoute(actionData) {
    const action = String(actionData?.action ?? '').toUpperCase();
    const version = String(actionData?.params?.VERSION ?? '0');
    if (action === 'SEND') return { capabilityAction: 'send', method: 'send' };
    if (action === 'ISSUE') return { capabilityAction: 'issuance', method: 'issuance' };
    if (action === 'MINT') return { capabilityAction: 'mint', method: 'issuance' };
    if (action === 'DESTROY') return { capabilityAction: 'destroy', method: 'destroy' };
    if (action === 'BROADCAST') return { capabilityAction: 'broadcast', method: 'broadcast' };
    if (action === 'DIVIDEND') return { capabilityAction: 'dividend', method: 'dividend' };
    if (action === 'SWEEP') return { capabilityAction: 'sweep', method: 'sweep' };
    if (action === 'DISPENSE') return { capabilityAction: 'dispense', method: 'dispense' };
    if (action === 'DISPENSER') {
        return version === '1'
            ? { capabilityAction: 'closeDispenser', method: 'dispenser' }
            : { capabilityAction: 'dispenser', method: 'dispenser' };
    }
    if (action === 'ORDER') {
        return version === '1'
            ? { capabilityAction: 'cancel', method: 'cancel' }
            : { capabilityAction: 'order', method: 'order' };
    }
    throw partyUnsupported(action || 'unknown', `PartyWallet does not support ${action || 'this action'}`);
}

export async function mapPartyActionRequest({
    actionData,
    query,
    config,
    source,
    normalizeAddress = (value) => value,
    now = Date.now(),
}) {
    const common = { actionData, query, config, source, normalizeAddress, now };
    switch (String(actionData?.action ?? '').toUpperCase()) {
    case 'ISSUE':
    case 'MINT': return issuanceRequest(common);
    case 'DESTROY': return destroyRequest(common);
    case 'BROADCAST': return broadcastRequest(common);
    case 'DIVIDEND': return dividendRequest(common);
    case 'SWEEP': return sweepRequest(common);
    case 'ORDER': return orderRequest(common);
    case 'DISPENSER': return dispenserRequest(common);
    case 'DISPENSE': return dispenseRequest(common);
    default:
        throw partyUnsupported(actionData?.action ?? 'unknown', 'PartyWallet action mapping is unavailable');
    }
}

export async function composePartyActionForConfirm({ sdk, actionData, encoderOpts, source }) {
    const route = partyActionRoute(actionData);
    const composed = await sdk.party.composeAction(route.capabilityAction, {
        actionData,
        sourceAddress: source,
        publicKey: encoderOpts.pubkey,
        change: encoderOpts.change ?? source,
        fee: encoderOpts.fee,
        feePerKb: encoderOpts.feePerKb,
        utxos: encoderOpts.utxos,
    });
    return {
        actionString: composed.actionString,
        approvedActionString: composed.actionString,
        action: actionData.action,
        version: null,
        bareNativePayment: false,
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
        }),
        releaseEncoderInputs: undefined,
        encoderOpts,
        compression: null,
    };
}
