// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { buildExpectedOutputs } from '../../../core/src/flows/confirmChecks.js';
import { PARTY_ORDER_EXPIRATION_BY_PROTOCOL } from '../fields/protocolFields.js';
import { protocolToWalletAddress } from './addressForms.js';
import { freeFairmintAmountRefusal } from './partyActionRefusals.js';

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

function parseInteger(value, label, { allowZero = true } = {}) {
    const text = String(value ?? '').trim();
    if (!/^\d+$/.test(text)) throw new TypeError(`${label} must be a non-negative integer`);
    const parsed = BigInt(text);
    if (!allowZero && parsed === 0n) throw new TypeError(`${label} must be positive`);
    return parsed;
}

function parseNumber(value, label, { integer = false, minimum, maximum } = {}) {
    const text = String(value ?? '').trim();
    const parsed = Number(text);
    if (!text || !Number.isFinite(parsed) || (integer && !Number.isSafeInteger(parsed))) {
        throw new TypeError(`${label} must be a finite ${integer ? 'integer' : 'number'}`);
    }
    if (minimum !== undefined && parsed < minimum) {
        throw new TypeError(`${label} must be at least ${minimum}`);
    }
    if (maximum !== undefined && parsed >= maximum) {
        throw new TypeError(`${label} must be less than ${maximum}`);
    }
    return parsed;
}

function parseFiatCents(value, label) {
    const text = String(value ?? '').trim();
    const match = /^(\d+)(?:\.(\d+))?$/.exec(text);
    if (!match) throw new TypeError(`${label} must be a non-negative decimal`);
    const fraction = match[2] ?? '';
    if (fraction.length > 2) throw new TypeError(`${label} has more than 2 decimal places`);
    const cents = BigInt(match[1]) * 100n + BigInt(fraction.padEnd(2, '0') || '0');
    if (cents === 0n) throw new TypeError(`${label} must be positive`);
    return cents;
}

function optionalInteger(params, keys, label, options) {
    const key = keys.find((candidate) => params[candidate] !== undefined && params[candidate] !== '');
    return key ? parseInteger(params[key], label, options) : undefined;
}

function optionalAmount(params, keys, label, divisible) {
    const key = keys.find((candidate) => params[candidate] !== undefined && params[candidate] !== '');
    return key ? parseDecimal(params[key], label, { divisible, allowZero: true }) : undefined;
}

function requireOutpoint(value, label = 'UTXO') {
    const outpoint = requireText(value, label).toLowerCase();
    if (!/^[0-9a-f]{64}:(?:0|[1-9]\d*)$/.test(outpoint)) {
        throw new TypeError(`${label} must use txid:vout form`);
    }
    return outpoint;
}

function assertVersionZero(actionData) {
    const version = String(actionData?.params?.VERSION ?? '0');
    if (version !== '0') {
        throw partyUnsupported(actionData.action, `PartyWallet does not support ${actionData.action} version ${version}`);
    }
}

async function assetInfo(query, config, asset) {
    const response = config.protocol === 'counterparty'
        ? await query.getAssetInfo(asset)
        : await query.getAssetInfo({ asset });
    return rowsOf(response)[0] ?? response;
}

function assetInfoDivisible(row, asset) {
    if (typeof row?.divisible === 'boolean') return row.divisible;
    if (row?.divisible === 0 || row?.divisible === 1) return row.divisible === 1;
    throw new Error(`PartyWallet could not determine divisibility for ${asset}`);
}

async function assetDivisible(query, config, asset) {
    if ([config.nativeAsset, config.protocolAsset].includes(asset.toUpperCase())) return true;
    return assetInfoDivisible(await assetInfo(query, config, asset), asset);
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

function issueLocks(params, action, protocol) {
    const supplyLocks = ['LOCK_MAX_SUPPLY', 'LOCK_MAX_MINT', 'LOCK_MINT', 'LOCK_MINT_SUPPLY'];
    const descriptionLock = enabled(params.LOCK_DESCRIPTION);
    const otherLocks = Object.keys(params).filter((key) => (
        key.startsWith('LOCK_') && key !== 'LOCK_DESCRIPTION'
        && !supplyLocks.includes(key) && enabled(params[key])
    ));
    if (otherLocks.length > 0) {
        throw partyUnsupported(action, `PartyWallet cannot map ${action} fields: ${otherLocks.join(', ')}`);
    }
    if (descriptionLock && protocol === 'dogeparty') {
        throw partyUnsupported(action, 'Dogeparty has no description lock');
    }
    return {
        supply: supplyLocks.some((key) => enabled(params[key])),
        description: descriptionLock,
    };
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
        const locks = issueLocks(params, action, config.protocol);
        if (!locks.supply && !locks.description) {
            throw partyUnsupported(action, 'The selected ISSUE locks have no protocol issuance equivalent');
        }
        const info = await assetInfo(query, config, asset);
        return {
            method: 'issuance',
            params: {
                asset,
                quantity: 0n,
                divisible: assetInfoDivisible(info, asset),
                ...(locks.supply ? { lock: true } : {}),
                ...(locks.description ? { description: 'LOCK_DESCRIPTION' } : {}),
            },
        };
    }
    if (version !== '0') {
        throw partyUnsupported(action, `PartyWallet does not support ISSUE version ${version}`);
    }

    assertOnly(params, [
        'TICK', 'DECIMALS', 'MAX_SUPPLY', 'MINT_SUPPLY', 'DESCRIPTION', 'TRANSFER',
        'MIME_TYPE', 'RESET',
        'LOCK_MAX_SUPPLY', 'LOCK_MINT', 'LOCK_MINT_SUPPLY', 'LOCK_DESCRIPTION',
        'LOCK_MAX_MINT', 'LOCK_SLEEP', 'LOCK_CALLBACK',
    ], action);
    const locks = issueLocks(params, action, config.protocol);
    const mimeType = String(params.MIME_TYPE ?? '').trim();
    if (mimeType && config.protocol !== 'counterparty') {
        throw partyUnsupported(action, 'Dogeparty issuances do not support a MIME type');
    }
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
            quantity: locks.description
                ? 0n
                : parseDecimal(quantityText, 'Issuance quantity', { divisible, allowZero: true }),
            divisible,
            lock: locks.supply,
            ...(enabled(params.RESET) ? { reset: true } : {}),
            ...(locks.description
                ? { description: 'LOCK_DESCRIPTION' }
                : (params.DESCRIPTION !== undefined ? { description: String(params.DESCRIPTION) } : {})),
            ...(!locks.description && mimeType ? { mime_type: mimeType } : {}),
            ...(!locks.description && params.TRANSFER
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

function broadcastRequest({ actionData, config, now }) {
    const params = actionData.params ?? {};
    assertOnly(params, ['MESSAGE', 'VALUE', 'FEE_FRACTION', 'TIMESTAMP', 'MIME_TYPE'], actionData.action);
    const mimeType = String(params.MIME_TYPE ?? '').trim();
    if (mimeType && config.protocol !== 'counterparty') {
        throw partyUnsupported(actionData.action, 'Dogeparty broadcasts do not support a MIME type');
    }
    return {
        method: 'broadcast',
        params: {
            timestamp: params.TIMESTAMP === undefined || params.TIMESTAMP === ''
                ? Math.floor(now / 1000)
                : parseNumber(params.TIMESTAMP, 'Broadcast timestamp', { integer: true, minimum: 0 }),
            value: params.VALUE === undefined || params.VALUE === ''
                ? -1
                : parseNumber(params.VALUE, 'Broadcast value'),
            fee_fraction: params.FEE_FRACTION === undefined || params.FEE_FRACTION === ''
                ? 0
                : parseNumber(params.FEE_FRACTION, 'Broadcast fee fraction', {
                    minimum: 0,
                    maximum: 1,
                }),
            text: requireText(params.MESSAGE, 'Broadcast message'),
            ...(mimeType ? { mime_type: mimeType } : {}),
        },
    };
}

function addressPreferencesRequest({ actionData, now }) {
    const params = actionData.params ?? {};
    assertOnly(params, [
        'FEE_PREFERENCE', 'REQUIRE_MEMO', 'DISPENSER_PREFERENCE', 'MEMO',
    ], actionData.action);
    const requireMemo = String(params.REQUIRE_MEMO ?? '');
    if (requireMemo !== '0' && requireMemo !== '1') {
        throw new TypeError('Require memo preference must be 0 or 1');
    }
    return {
        method: 'broadcast',
        params: {
            timestamp: Math.floor(now / 1000),
            value: -1,
            fee_fraction: 0,
            text: `options ${requireMemo}`,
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

function oracleDispenserFee(actionData, composed) {
    const params = actionData?.params ?? {};
    const oracleAddress = String(params.ORACLE_ADDRESS ?? '').trim();
    if (String(actionData?.action ?? '').toUpperCase() !== 'DISPENSER'
        || String(params.VERSION ?? '0') !== '0' || !oracleAddress) {
        return null;
    }
    const response = composed?.composed ?? {};
    const fee = parseInteger(
        response.btc_out ?? response.doge_out,
        'Oracle dispenser protocol output',
    );
    if (fee === 0n) return null;
    const value = fee <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(fee) : fee.toString();
    return {
        output: { address: oracleAddress, value },
        quote: {
            valid: true,
            oracleAddress,
            requiredFeeSats: value,
            belowDust: false,
        },
    };
}

function orderExpiration(value, now, config, action) {
    const limits = PARTY_ORDER_EXPIRATION_BY_PROTOCOL[config.protocol];
    if (!limits) throw partyUnsupported(action, 'Order expiration has no protocol limit');
    if (value === undefined || value === '') return Math.min(limits.defaultBlocks, limits.capBlocks);
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) throw new TypeError('Order expiration is invalid');
    const blocks = parsed > limits.capBlocks
        ? Math.ceil((parsed - Math.floor(now / 1000)) / limits.blockSeconds)
        : parsed;
    if (blocks < 1 || blocks > limits.capBlocks) {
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
    return {
        asset,
        giveQuantity: row.give_quantity,
        mainchainrate: row.mainchainrate ?? row.satoshirate,
        openAddress: row.open_address ?? row.destination ?? row.address,
        oracleAddress: row.oracle_address,
    };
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
    if (version === '2') {
        assertOnly(params, ['DISPENSER_ACTION_INDEX', 'GIVE_ESCROW'], actionData.action);
        const reference = requireText(params.DISPENSER_ACTION_INDEX, 'Dispenser reference');
        const dispenser = await resolveDispenser(query, source, reference, actionData.action);
        const openAddress = dispenser.openAddress && dispenser.openAddress !== source
            ? normalizedAddress(dispenser.openAddress, normalizeAddress)
            : null;
        if (config.protocol === 'counterparty' && openAddress) {
            throw partyUnsupported(
                actionData.action,
                'Counterparty requires the dispenser address to match the source address',
            );
        }
        return {
            method: 'dispenser',
            params: {
                asset: dispenser.asset,
                give_quantity: parseInteger(
                    dispenser.giveQuantity, 'Existing dispenser give quantity', { allowZero: false },
                ),
                escrow_quantity: await atomicAsset(
                    query, config, dispenser.asset, params.GIVE_ESCROW, 'Refill amount',
                ),
                mainchainrate: parseInteger(
                    dispenser.mainchainrate, 'Existing dispenser price', { allowZero: false },
                ),
                status: openAddress ? 1 : 0,
                ...(openAddress ? { open_address: openAddress } : {}),
                ...(dispenser.oracleAddress
                    ? { oracle_address: normalizedAddress(dispenser.oracleAddress, normalizeAddress) }
                    : {}),
            },
        };
    }
    if (version !== '0') {
        throw partyUnsupported(actionData.action, `PartyWallet does not support DISPENSER version ${version}`);
    }
    assertOnly(params, [
        'GIVE_COIN', 'GIVE_TICK', 'GIVE_AMOUNT', 'GIVE_ESCROW', 'GET_COIN', 'GET_TICK',
        'GET_AMOUNT', 'GET_ADDRESS', 'ORACLE_ADDRESS', 'FIAT_CODE', 'FIAT_AMOUNT',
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
    const oracleAddress = params.ORACLE_ADDRESS
        ? normalizedAddress(params.ORACLE_ADDRESS, normalizeAddress)
        : null;
    if (!oracleAddress && (String(params.FIAT_CODE ?? '').trim()
        || String(params.FIAT_AMOUNT ?? '').trim())) {
        throw partyUnsupported(actionData.action, 'Protocol fiat pricing requires an oracle address');
    }
    const divisible = await assetDivisible(query, config, asset);
    return {
        method: 'dispenser',
        params: {
            asset,
            give_quantity: parseDecimal(params.GIVE_AMOUNT, 'Give amount', { divisible }),
            escrow_quantity: parseDecimal(params.GIVE_ESCROW, 'Escrow amount', { divisible }),
            mainchainrate: oracleAddress
                ? parseFiatCents(params.FIAT_AMOUNT, 'Fiat dispenser price')
                : await atomicAsset(
                    query, config, config.nativeAsset, params.GET_AMOUNT, 'Dispenser price', { divisible: true },
                ),
            status: openAddress ? 1 : 0,
            ...(openAddress ? { open_address: openAddress } : {}),
            ...(oracleAddress ? { oracle_address: oracleAddress } : {}),
        },
        confirmation: { divisible },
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

async function mpmaRequest({ actionData, query, config, normalizeAddress }) {
    const params = actionData.params ?? {};
    assertOnly(params, ['TICK', 'MEMO', 'LEGS'], actionData.action);
    if (!Array.isArray(params.LEGS) || params.LEGS.length < 2) {
        throw partyUnsupported(actionData.action, 'MPMA requires at least two send legs');
    }
    const assets = [];
    const destinations = [];
    const quantities = [];
    const memos = [];
    let hasMemo = false;
    for (const [index, leg] of params.LEGS.entries()) {
        if (!leg || typeof leg !== 'object' || Array.isArray(leg)) {
            throw new TypeError(`Send leg ${index + 1} is invalid`);
        }
        assertOnly(leg, ['TICK', 'AMOUNT', 'DESTINATION', 'MEMO'], actionData.action);
        const asset = requireText(leg.TICK ?? params.TICK, `Send leg ${index + 1} token`);
        const destination = normalizedAddress(
            leg.DESTINATION,
            normalizeAddress,
        );
        const quantity = await atomicAsset(
            query,
            config,
            asset,
            leg.AMOUNT,
            `Send leg ${index + 1} amount`,
        );
        const memo = String(leg.MEMO ?? params.MEMO ?? '');
        assets.push(asset);
        destinations.push(destination);
        quantities.push(quantity.toString());
        memos.push(memo);
        if (memo) hasMemo = true;
    }
    return {
        method: 'mpma',
        params: {
            assets: assets.join(','),
            destinations: destinations.join(','),
            quantities: quantities.join(','),
            ...(hasMemo ? { memos, memos_are_hex: false } : {}),
        },
    };
}

function fairminterRequest({ actionData }) {
    assertVersionZero(actionData);
    const params = actionData.params ?? {};
    const priceFields = Object.freeze({
        LOT_PRICE: 'lot_price',
        PRICE: 'price',
    });
    const quantityFields = Object.freeze({
        LOT_SIZE: 'lot_size',
        MAX_MINT_PER_TX: 'max_mint_per_tx',
        MAX_MINT_PER_ADDRESS: 'max_mint_per_address',
        HARD_CAP: 'hard_cap',
        PREMINT_QUANTITY: 'premint_quantity',
        SOFT_CAP: 'soft_cap',
        POOL_QUANTITY: 'pool_quantity',
        QUANTITY_BY_PRICE: 'quantity_by_price',
    });
    const integerFields = Object.freeze({
        START_BLOCK: 'start_block',
        END_BLOCK: 'end_block',
        SOFT_CAP_DEADLINE_BLOCK: 'soft_cap_deadline_block',
    });
    const booleanFields = Object.freeze({
        BURN_PAYMENT: 'burn_payment',
        LOCK_DESCRIPTION: 'lock_description',
        LOCK_QUANTITY: 'lock_quantity',
        DIVISIBLE: 'divisible',
    });
    assertOnly(params, [
        'TICK', 'ASSET_PARENT', ...Object.keys(priceFields), ...Object.keys(quantityFields),
        ...Object.keys(integerFields), ...Object.keys(booleanFields),
        'MINTED_ASSET_COMMISSION', 'DESCRIPTION', 'MIME_TYPE', 'LP_ASSET',
    ], actionData.action);
    const request = { asset: requireText(params.TICK, 'Fairminter token') };
    if (params.ASSET_PARENT) request.asset_parent = requireText(params.ASSET_PARENT, 'Parent token');
    for (const [field, wireField] of Object.entries(priceFields)) {
        const value = optionalAmount(params, [field], wireField, true);
        if (value !== undefined) request[wireField] = value;
    }
    const divisible = params.DIVISIBLE === undefined || params.DIVISIBLE === ''
        ? true
        : enabled(params.DIVISIBLE);
    for (const [field, wireField] of Object.entries(quantityFields)) {
        const value = optionalAmount(params, [field], wireField, divisible);
        if (value !== undefined) request[wireField] = value;
    }
    for (const [field, wireField] of Object.entries(integerFields)) {
        const value = optionalInteger(params, [field], wireField);
        if (value !== undefined) request[wireField] = value;
    }
    for (const [field, wireField] of Object.entries(booleanFields)) {
        if (params[field] !== undefined && params[field] !== '') request[wireField] = enabled(params[field]);
    }
    if (params.MINTED_ASSET_COMMISSION !== undefined && params.MINTED_ASSET_COMMISSION !== '') {
        const commission = Number(params.MINTED_ASSET_COMMISSION);
        if (!Number.isFinite(commission) || commission < 0 || commission > 1) {
            throw new TypeError('Minted asset commission must be between 0 and 1');
        }
        request.minted_asset_commission = commission;
    }
    if (params.DESCRIPTION !== undefined) request.description = String(params.DESCRIPTION);
    if (params.MIME_TYPE !== undefined) request.mime_type = String(params.MIME_TYPE);
    if (params.LP_ASSET) request.lp_asset = requireText(params.LP_ASSET, 'LP token');
    return { method: 'fairminter', params: request };
}

function isZeroAmount(value) {
    return /^0+(?:\.0+)?$/.test(String(value ?? '').trim());
}

async function fairmintRequest({ actionData, query, config, loadFairminter }) {
    assertVersionZero(actionData);
    const params = actionData.params ?? {};
    assertOnly(params, ['TICK', 'AMOUNT'], actionData.action);
    const asset = requireText(params.TICK, 'Fairmint token');
    const fairminter = typeof loadFairminter === 'function'
        ? await loadFairminter(asset)
        : null;
    const free = fairminter && isZeroAmount(fairminter.price ?? fairminter.lot_price);
    if (free && params.AMOUNT !== undefined && params.AMOUNT !== '') {
        throw freeFairmintAmountRefusal();
    }
    return {
        method: 'fairmint',
        params: {
            asset,
            ...(params.AMOUNT !== undefined && params.AMOUNT !== '' && !free
                ? { quantity: await atomicAsset(query, config, asset, params.AMOUNT, 'Fairmint amount') }
                : {}),
        },
        confirmation: { fairminter },
    };
}

async function attachRequest({ actionData, query, config }) {
    assertVersionZero(actionData);
    const params = actionData.params ?? {};
    assertOnly(params, ['TICK', 'AMOUNT', 'UTXO_VALUE'], actionData.action);
    const asset = requireText(params.TICK, 'Attach token');
    const utxoValue = optionalInteger(params, ['UTXO_VALUE'], 'UTXO value', { allowZero: false });
    return {
        method: 'attach',
        params: {
            asset,
            quantity: await atomicAsset(query, config, asset, params.AMOUNT, 'Attach amount'),
            ...(utxoValue !== undefined ? { utxo_value: utxoValue } : {}),
        },
    };
}

async function detachRequest({ actionData, normalizeAddress, loadUtxoBalances }) {
    assertVersionZero(actionData);
    const params = actionData.params ?? {};
    assertOnly(params, ['UTXO', 'DESTINATION'], actionData.action);
    const utxo = requireOutpoint(params.UTXO);
    const balances = typeof loadUtxoBalances === 'function'
        ? rowsOf(await loadUtxoBalances(utxo))
        : [];
    return {
        method: 'detach',
        params: {
            utxo,
            ...(params.DESTINATION
                ? { destination: normalizedAddress(params.DESTINATION, normalizeAddress) }
                : {}),
        },
        confirmation: { balances },
    };
}

function moveToUtxoRequest({ actionData, normalizeAddress }) {
    assertVersionZero(actionData);
    const params = actionData.params ?? {};
    assertOnly(params, ['UTXO', 'DESTINATION', 'UTXO_VALUE'], actionData.action);
    const utxoValue = optionalInteger(params, ['UTXO_VALUE'], 'UTXO value', { allowZero: false });
    return {
        method: 'movetoutxo',
        params: {
            utxo: requireOutpoint(params.UTXO),
            destination: normalizedAddress(params.DESTINATION, normalizeAddress),
            ...(utxoValue !== undefined ? { utxo_value: utxoValue } : {}),
        },
    };
}

function orderMatchId(row) {
    const direct = row?.order_match_id ?? row?.match_id ?? row?.id;
    if (typeof direct === 'string' && /^[0-9a-f]{64}_[0-9a-f]{64}$/i.test(direct)) return direct;
    const first = row?.tx0_hash ?? row?.order0_hash;
    const second = row?.tx1_hash ?? row?.order1_hash;
    if (/^[0-9a-f]{64}$/i.test(first) && /^[0-9a-f]{64}$/i.test(second)) return `${first}_${second}`;
    return null;
}

async function resolveOrderMatch(query, source, reference, action) {
    const responses = [];
    if (typeof query.getOrderMatches === 'function') {
        responses.push(await query.getOrderMatches({ address: source, status: 'pending' }));
    }
    else if (typeof query.getMatches === 'function') responses.push(await query.getMatches({ address: source }));
    else if (typeof query.getHistory === 'function') responses.push(await query.getHistory({ address: source }));
    const row = responses.flatMap(rowsOf).find((candidate) => (
        orderMatchId(candidate) === reference || rowIdentity(candidate).includes(reference)
    ));
    const id = orderMatchId(row);
    if (!id) throw partyUnsupported(action, `PartyWallet could not resolve order match ${reference}`);
    return { id, row };
}

function exactMatchQuantity(row, side, action) {
    const atomic = row?.[`${side}_quantity`];
    if (typeof atomic === 'bigint' && atomic > 0n) return atomic;
    const atomicText = String(atomic ?? '').trim();
    if (/^\d+$/.test(atomicText)) {
        const value = BigInt(atomicText);
        if (value > 0n && (typeof atomic !== 'number' || Number.isSafeInteger(atomic))) return value;
    }
    const normalized = row?.[`${side}_quantity_normalized`];
    try {
        return parseDecimal(normalized, 'Order match payment', { divisible: true });
    } catch {
        throw partyUnsupported(action, 'PartyWallet could not read the native-coin amount owed by this match');
    }
}

function coinpayExpectedOutput(row, config, source, action) {
    const forwardNative = row?.forward_asset === config.nativeAsset;
    const backwardNative = row?.backward_asset === config.nativeAsset;
    if (forwardNative === backwardNative) {
        throw partyUnsupported(action, 'PartyWallet could not identify the native-coin side of this match');
    }
    const payer = forwardNative ? row.tx0_address : row.tx1_address;
    const payee = forwardNative ? row.tx1_address : row.tx0_address;
    if (String(payer ?? '') !== String(source) || typeof payee !== 'string' || !payee) {
        throw partyUnsupported(action, 'PartyWallet could not verify the payer and recipient for this match');
    }
    const amount = exactMatchQuantity(row, forwardNative ? 'forward' : 'backward', action);
    return {
        address: protocolToWalletAddress(payee, config),
        value: amount <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(amount) : amount.toString(),
    };
}

async function btcpayRequest({ actionData, query, config, source }) {
    assertVersionZero(actionData);
    const params = actionData.params ?? {};
    assertOnly(params, ['ORDER_MATCH_ID', 'ORDER_MATCH_ACTION_INDEX'], actionData.action);
    const reference = requireText(
        params.ORDER_MATCH_ID ?? params.ORDER_MATCH_ACTION_INDEX,
        'Order match reference',
    );
    if (!params.ORDER_MATCH_ID && config.protocol !== 'counterparty'
        && !/^[0-9a-f]{64}_[0-9a-f]{64}$/i.test(reference)) {
        throw partyUnsupported(
            actionData.action,
            'Dogeparty BTCPay requires the protocol order-match id',
        );
    }
    const match = await resolveOrderMatch(query, source, reference, actionData.action);
    return {
        method: 'btcpay',
        params: { order_match_id: match.id },
        expectedOutputs: [coinpayExpectedOutput(match.row, config, source, actionData.action)],
    };
}

export function partyActionRoute(actionData) {
    const action = String(actionData?.action ?? '').toUpperCase();
    const version = String(actionData?.params?.VERSION ?? '0');
    if (action === 'SEND') {
        return Array.isArray(actionData?.params?.LEGS)
            ? { capabilityAction: 'mpma', method: 'mpma' }
            : { capabilityAction: 'send', method: 'send' };
    }
    if (action === 'MPMA') return { capabilityAction: 'mpma', method: 'mpma' };
    if (action === 'ISSUE') return { capabilityAction: 'issuance', method: 'issuance' };
    if (action === 'MINT') return { capabilityAction: 'mint', method: 'issuance' };
    if (action === 'DESTROY') return { capabilityAction: 'destroy', method: 'destroy' };
    if (action === 'BROADCAST') return { capabilityAction: 'broadcast', method: 'broadcast' };
    if (action === 'ADDRESS') return { capabilityAction: 'broadcast', method: 'broadcast' };
    if (action === 'DIVIDEND') return { capabilityAction: 'dividend', method: 'dividend' };
    if (action === 'SWEEP') return { capabilityAction: 'sweep', method: 'sweep' };
    if (action === 'DISPENSE') return { capabilityAction: 'dispense', method: 'dispense' };
    if (action === 'FAIRMINTER') return { capabilityAction: 'fairminter', method: 'fairminter' };
    if (action === 'FAIRMINT') return { capabilityAction: 'fairmint', method: 'fairmint' };
    if (action === 'ATTACH') return { capabilityAction: 'attach', method: 'attach' };
    if (action === 'DETACH') return { capabilityAction: 'detach', method: 'detach' };
    if (action === 'MOVETOUTXO') return { capabilityAction: 'movetoutxo', method: 'movetoutxo' };
    if (action === 'BTCPAY' || action === 'COINPAY') {
        return { capabilityAction: 'btcpay', method: 'btcpay' };
    }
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
    loadFairminter,
    loadUtxoBalances,
}) {
    const common = {
        actionData,
        query,
        config,
        source,
        normalizeAddress,
        now,
        loadFairminter,
        loadUtxoBalances,
    };
    switch (String(actionData?.action ?? '').toUpperCase()) {
    case 'SEND':
    case 'MPMA': return mpmaRequest(common);
    case 'ISSUE':
    case 'MINT': return issuanceRequest(common);
    case 'DESTROY': return destroyRequest(common);
    case 'BROADCAST': return broadcastRequest(common);
    case 'ADDRESS': return addressPreferencesRequest(common);
    case 'DIVIDEND': return dividendRequest(common);
    case 'SWEEP': return sweepRequest(common);
    case 'ORDER': return orderRequest(common);
    case 'DISPENSER': return dispenserRequest(common);
    case 'DISPENSE': return dispenseRequest(common);
    case 'FAIRMINTER': return fairminterRequest(common);
    case 'FAIRMINT': return fairmintRequest(common);
    case 'ATTACH': return attachRequest(common);
    case 'DETACH': return detachRequest(common);
    case 'MOVETOUTXO': return moveToUtxoRequest(common);
    case 'BTCPAY':
    case 'COINPAY': return btcpayRequest(common);
    default:
        throw partyUnsupported(actionData?.action ?? 'unknown', 'PartyWallet action mapping is unavailable');
    }
}

function exactOutputValue(value, label) {
    const text = String(value ?? '').trim();
    if (!/^\d+$/.test(text)) throw new Error(`PartyWallet could not verify ${label}`);
    const amount = BigInt(text);
    return amount <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(amount) : amount.toString();
}

function partyGuardAllowances({ sdk, actionData, encoderOpts, composed }) {
    const action = String(actionData?.action ?? '').toUpperCase();
    const params = actionData?.params ?? {};
    const network = String(sdk?.network ?? '');
    const dogeparty = network.startsWith('dogecoin-');
    const counterparty = network.startsWith('bitcoin-');
    if (!dogeparty && !counterparty) {
        throw new Error(`PartyWallet cannot select protocol allowances for ${network || 'this network'}`);
    }

    const payment = action === 'BTCPAY' || action === 'COINPAY';
    const addressed = payment && Array.isArray(composed?.expectedOutputs)
        ? composed.expectedOutputs.slice()
        : (Array.isArray(encoderOpts?.customOutputs) ? encoderOpts.customOutputs.slice() : []);

    const transfer = String(params.TRANSFER ?? '').trim();
    if ((action === 'ISSUE' || action === 'MINT') && transfer) {
        addressed.push({ address: transfer, value: dogeparty ? 1_000_000 : 330 });
    }

    if (action === 'MOVETOUTXO' && composed?.partyParsed?.ok) {
        addressed.push(...(Array.isArray(composed.verifiedOutputs) ? composed.verifiedOutputs : []));
    }

    const dispenserVersion = String(params.VERSION ?? '0');
    const oracleAddress = String(
        params.ORACLE_ADDRESS
        ?? (dispenserVersion === '2' ? composed?.request?.oracle_address : ''),
    ).trim();
    if (action === 'DISPENSER' && ['0', '2'].includes(dispenserVersion) && oracleAddress) {
        const response = composed?.composed ?? {};
        const fee = exactOutputValue(
            dogeparty ? response.doge_out : response.btc_out,
            'the oracle dispenser usage fee',
        );
        const oracleOutputAddress = dogeparty
            ? protocolToWalletAddress(oracleAddress, {
                protocol: 'dogeparty',
                networkKind: network.replace(/^dogecoin-/, ''),
            })
            : oracleAddress;
        if (BigInt(fee) > 0n) addressed.push({ address: oracleOutputAddress, value: fee });
    }

    return {
        addressed,
        carrierOutputs: Array.isArray(composed?.carrierOutputs) ? composed.carrierOutputs : undefined,
    };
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
        rbf: encoderOpts.rbf,
        utxos: encoderOpts.utxos,
        customOutputs: encoderOpts.customOutputs,
    });
    const allowances = partyGuardAllowances({ sdk, actionData, encoderOpts, composed });
    // Keep the oracle quote for the confirmation; the allowance above already binds its output.
    const oracleFee = oracleDispenserFee(actionData, composed);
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
        oracleFeeQuote: oracleFee?.quote ?? null,
        adsPlan: { canSubmit: false },
        expectedOutputs: buildExpectedOutputs({
            customOutputs: allowances.addressed,
            encoding: composed.encoding,
            carrierOutputs: allowances.carrierOutputs,
        }),
        releaseEncoderInputs: undefined,
        encoderOpts,
        compression: null,
        partyParsed: composed.partyParsed ?? null,
    };
}
