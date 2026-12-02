// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { protocolToWalletAddress } from './addressForms.js';
import { partyCoinpayBlockDeadline } from '../coinpayDeadline.js';

const PAGE_LIMIT = 100;
// Bound the Exchange list's reads: Counterparty serves up to 1000 rows a page.
const MARKET_PAGE_SIZE = 1000;
const MARKET_ORDER_PAGES = 5;
const DISPENSER_STATUS = Object.freeze({
    0: 'open',
    10: 'closed',
    11: 'cancelling',
});
const QUOTE_PRIORITY = Object.freeze(['BTC', 'XCP', 'DOGE', 'XDP']);

function rowsOf(response) {
    if (Array.isArray(response)) return response;
    if (Array.isArray(response?.result)) return response.result;
    if (Array.isArray(response?.data)) return response.data;
    return [];
}

function detailOf(response) {
    if (Array.isArray(response)) return response[0] ?? null;
    if (Array.isArray(response?.result)) return response.result[0] ?? null;
    if (response?.result && typeof response.result === 'object') return response.result;
    if (response?.data && !Array.isArray(response.data) && typeof response.data === 'object') return response.data;
    return response && typeof response === 'object' ? response : null;
}

function pageOptions(opts = {}) {
    const limit = Number.isSafeInteger(Number(opts.limit)) && Number(opts.limit) > 0
        ? Number(opts.limit)
        : PAGE_LIMIT;
    const page = Number.isSafeInteger(Number(opts.page)) && Number(opts.page) > 0
        ? Number(opts.page)
        : 1;
    const out = { limit, offset: (page - 1) * limit, verbose: true };
    for (const key of ['cursor', 'sort', 'signal']) {
        if (opts[key] !== undefined) out[key] = opts[key];
    }
    return out;
}

function listEnvelope(response, data, opts = {}) {
    const totalValue = Number(response?.result_count ?? response?.total ?? data.length);
    const total = Number.isSafeInteger(totalValue) && totalValue >= data.length ? totalValue : data.length;
    return {
        data,
        total,
        page: Number(opts.page) > 0 ? Number(opts.page) : 1,
        limit: Number(opts.limit) > 0 ? Number(opts.limit) : PAGE_LIMIT,
    };
}

function decimalFromAtomic(value, divisible) {
    const text = String(value ?? '').trim();
    if (!/^-?\d+$/.test(text)) return null;
    if (!divisible) return BigInt(text).toString();
    const negative = text.startsWith('-');
    const digits = negative ? text.slice(1) : text;
    const padded = digits.padStart(9, '0');
    const whole = padded.slice(0, -8);
    const fraction = padded.slice(-8).replace(/0+$/, '');
    return `${negative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}

function normalizedField(row, normalized, atomic, divisible) {
    const served = row?.[normalized];
    if (served !== undefined && served !== null && served !== '') return String(served);
    return decimalFromAtomic(row?.[atomic], divisible);
}

function protocolStatus(value) {
    return String(value ?? '').trim().toLowerCase();
}

function actionValidity(value) {
    const status = protocolStatus(value);
    return status.startsWith('invalid') ? status : 'valid';
}

function orderLifecycle(row, giveRemaining, waitingForPayment = false) {
    const status = protocolStatus(row?.current_status ?? row?.order_status ?? row?.status);
    if (waitingForPayment || status === 'pending' || status === 'pending_coinpay') return 'open';
    if (status === 'open' && giveRemaining === '0') return 'filled';
    if (status === 'complete') return 'filled';
    return status || 'open';
}

function dispenserLifecycle(row) {
    const status = row?.current_status ?? row?.dispenser_status ?? row?.status;
    if (String(status) in DISPENSER_STATUS) return DISPENSER_STATUS[String(status)];
    const text = protocolStatus(status);
    if (text === 'closing') return 'cancelling';
    return text || 'open';
}

function pairSide(asset, nativeAsset) {
    return asset === nativeAsset
        ? { tick: '', coin: nativeAsset }
        : { tick: asset || '', coin: '' };
}

function orientPair(a, b) {
    const rankA = QUOTE_PRIORITY.indexOf(a);
    const rankB = QUOTE_PRIORITY.indexOf(b);
    let quoteIsB;
    if (rankA !== -1 || rankB !== -1) {
        quoteIsB = rankB !== -1 && (rankA === -1 || rankB < rankA);
    } else {
        quoteIsB = b > a;
    }
    return quoteIsB ? { tick1: a, tick2: b } : { tick1: b, tick2: a };
}

function isOpen(row) {
    return protocolStatus(row?.current_status ?? row?.state?.status) === 'open';
}

function orderMatchId(row) {
    const direct = row?.order_match_id ?? row?.match_id ?? row?.id;
    if (typeof direct === 'string' && /^[0-9a-f]{64}_[0-9a-f]{64}$/i.test(direct)) return direct;
    const first = row?.tx0_hash ?? row?.order0_hash;
    const second = row?.tx1_hash ?? row?.order1_hash;
    if (/^[0-9a-f]{64}$/i.test(first) && /^[0-9a-f]{64}$/i.test(second)) return `${first}_${second}`;
    return null;
}

function pendingOrderHashes(response) {
    const hashes = new Set();
    for (const row of rowsOf(response)) {
        const status = protocolStatus(row?.status ?? row?.coinpay_status);
        if (status !== 'pending' && status !== 'pending_coinpay') continue;
        for (const hash of [row?.tx0_hash, row?.tx1_hash, row?.order0_hash, row?.order1_hash]) {
            if (typeof hash === 'string' && /^[0-9a-f]{64}$/i.test(hash)) hashes.add(hash);
        }
    }
    return hashes;
}

function blockRowsOf(response) {
    const rows = rowsOf(response);
    if (rows.length > 0) return rows;
    const result = response?.result;
    if (result && typeof result === 'object' && !Array.isArray(result)) return Object.values(result);
    return [];
}

function decimalParts(value) {
    const match = /^(\d+)(?:\.(\d+))?$/.exec(String(value ?? '').trim());
    if (!match) return null;
    const fraction = match[2] ?? '';
    return { integer: BigInt(`${match[1]}${fraction}`), scale: fraction.length };
}

function decimalRatio(numerator, denominator, places = 18) {
    const top = decimalParts(numerator);
    const bottom = decimalParts(denominator);
    if (!top || !bottom || top.integer <= 0n || bottom.integer <= 0n) return null;
    const scaledTop = top.integer * (10n ** BigInt(bottom.scale + places));
    const scaledBottom = bottom.integer * (10n ** BigInt(top.scale));
    const quotient = scaledTop / scaledBottom;
    const digits = quotient.toString().padStart(places + 1, '0');
    const whole = digits.slice(0, -places);
    const fraction = digits.slice(-places).replace(/0+$/, '');
    return fraction ? `${whole}.${fraction}` : whole;
}

function walletAddressFields(raw, config) {
    return Object.fromEntries(Object.entries(raw).map(([key, value]) => {
        const addressField = key === 'source' || key === 'destination'
            || key === 'address' || key.endsWith('_address');
        return [key, addressField && typeof value === 'string'
            ? protocolToWalletAddress(value, config)
            : value];
    }));
}

/** Build XChain-shaped order, match, and dispenser reads over a protocol query client. */
export function createPartyMarketMethods(query, config) {
    if (!query || typeof query !== 'object') throw new TypeError('createPartyMarketMethods: query is required');
    if (!config?.nativeAsset) throw new TypeError('createPartyMarketMethods: config.nativeAsset is required');

    const nativeAsset = config.nativeAsset;
    const divisibleByAsset = new Map([[nativeAsset, true], [config.protocolAsset, true]]);
    const references = new Map();
    const matchReferences = new Map();
    const blockTimes = new Map();
    let blockTimeReadInFlight = null;
    let deadlineClockInFlight = null;

    async function cacheBlockTimes(rawRows) {
        if (config.protocol !== 'dogeparty' || typeof query.getBlocks !== 'function') return;
        if (blockTimeReadInFlight) await blockTimeReadInFlight;
        const blockIndexes = [...new Set(rawRows
            .filter((row) => row?.timestamp == null && row?.block_time == null)
            .map((row) => Number(row?.block_index))
            .filter((blockIndex) => Number.isSafeInteger(blockIndex) && blockIndex > 0
                && !blockTimes.has(blockIndex)))];
        if (blockIndexes.length === 0) return;
        blockTimeReadInFlight = Promise.resolve(query.getBlocks({ blockIndexes })).then((response) => {
            const found = new Set();
            for (const block of blockRowsOf(response)) {
                const blockIndex = Number(block?.block_index ?? block?.blockIndex);
                if (!Number.isSafeInteger(blockIndex) || !blockIndexes.includes(blockIndex)) continue;
                const blockTime = block?.block_time ?? block?.blockTime ?? block?.time ?? null;
                blockTimes.set(blockIndex, blockTime);
                found.add(blockIndex);
            }
            for (const blockIndex of blockIndexes) {
                if (!found.has(blockIndex)) blockTimes.set(blockIndex, null);
            }
        }).finally(() => { blockTimeReadInFlight = null; });
        await blockTimeReadInFlight;
    }

    async function deadlineTipHeight() {
        if (typeof query.getNetworkInfo !== 'function') return null;
        if (!deadlineClockInFlight) {
            deadlineClockInFlight = Promise.resolve()
                .then(() => query.getNetworkInfo())
                .then((info) => {
                    const network = config.networkKind === 'mainnet' ? 'mainnet' : 'testnet';
                    const explorerNetwork = info?.network_info?.[network];
                    const height = Number(info?.block_height ?? info?.tipHeight ?? explorerNetwork?.block_height);
                    return Number.isSafeInteger(height) && height > 0 ? height : null;
                }, () => null)
                .finally(() => { deadlineClockInFlight = null; });
        }
        return deadlineClockInFlight;
    }

    async function assetDivisible(asset, info) {
        if (!asset) return false;
        if (asset === nativeAsset || asset === config.protocolAsset) return true;
        if (typeof info?.divisible === 'boolean') return info.divisible;
        if (divisibleByAsset.has(asset)) return divisibleByAsset.get(asset);
        let divisible = false;
        if (typeof query.getAssetInfo === 'function') {
            try {
                const response = config.protocol === 'counterparty'
                    ? await query.getAssetInfo(asset)
                    : await query.getAssetInfo({ asset });
                const row = detailOf(response);
                divisible = row?.divisible === true || row?.divisible === 1;
            } catch {
                divisible = false;
            }
        }
        divisibleByAsset.set(asset, divisible);
        return divisible;
    }

    function remember(kind, raw, row) {
        const hash = raw?.tx_hash ?? raw?.order_hash ?? raw?.dispenser_hash;
        if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/i.test(hash)) return;
        const reference = String(row.action_index ?? hash);
        const entry = { kind, hash, reference };
        references.set(reference, entry);
        references.set(hash, entry);
    }

    async function orderRow(raw, reference, waitingOrderHashes = null) {
        if (!raw || typeof raw !== 'object') return null;
        raw = walletAddressFields(raw, config);
        const giveAsset = String(raw.give_asset ?? raw.give_tick ?? '');
        const getAsset = String(raw.get_asset ?? raw.get_tick ?? '');
        const [giveDivisible, getDivisible] = await Promise.all([
            assetDivisible(giveAsset, raw.give_asset_info),
            assetDivisible(getAsset, raw.get_asset_info),
        ]);
        const giveAmount = normalizedField(raw, 'give_quantity_normalized', 'give_quantity', giveDivisible)
            ?? String(raw.give_amount ?? '');
        const getAmount = normalizedField(raw, 'get_quantity_normalized', 'get_quantity', getDivisible)
            ?? String(raw.get_amount ?? '');
        const giveRemaining = normalizedField(raw, 'give_remaining_normalized', 'give_remaining', giveDivisible)
            ?? giveAmount;
        const getRemaining = normalizedField(raw, 'get_remaining_normalized', 'get_remaining', getDivisible)
            ?? getAmount;
        const orderHash = raw.tx_hash ?? raw.order_hash;
        const waitingForPayment = waitingOrderHashes?.has(orderHash) === true;
        const lifecycle = orderLifecycle(raw, giveRemaining, waitingForPayment);
        const lifecycleGiveRemaining = waitingForPayment ? null : giveRemaining;
        const lifecycleGetRemaining = waitingForPayment ? null : getRemaining;
        const give = pairSide(giveAsset, nativeAsset);
        const get = pairSide(getAsset, nativeAsset);
        const actionIndex = reference ?? raw.action_index ?? raw.tx_index ?? raw.tx_hash;
        const row = {
            ...raw,
            action_index: String(actionIndex),
            give_tick: give.tick,
            give_coin: give.coin,
            get_tick: get.tick,
            get_coin: get.coin,
            give_amount: giveAmount,
            get_amount: getAmount,
            give_remaining: lifecycleGiveRemaining,
            get_remaining: lifecycleGetRemaining,
            status: actionValidity(raw.status),
            current_status: lifecycle,
            state: {
                ...(raw.state && typeof raw.state === 'object' ? raw.state : {}),
                status: lifecycle,
                give_remaining: lifecycleGiveRemaining,
                expiration: orderExpiryBlock(raw),
            },
            ...(waitingForPayment ? { coinpay_status: 'pending_coinpay' } : {}),
            expiration: orderExpiryBlock(raw),
        };
        remember('order', raw, row);
        return row;
    }

    // Give an order's expiry as the absolute block the chain clock (createPartySdkFactory chainClock) is measured in.
    function orderExpiryBlock(raw) {
        const block = Number(raw.expire_index);
        return Number.isSafeInteger(block) && block > 0 ? block : null;
    }

    async function orderMatchRow(raw, tipHeight) {
        if (!raw || typeof raw !== 'object') return null;
        raw = walletAddressFields(raw, config);
        const status = protocolStatus(raw.status ?? raw.coinpay_status);
        if (status !== 'pending' && status !== 'pending_coinpay') return null;
        const id = orderMatchId(raw);
        if (!id) return null;
        const forwardAsset = String(raw.forward_asset ?? raw.give_asset ?? '');
        const backwardAsset = String(raw.backward_asset ?? raw.get_asset ?? '');
        const [forwardDivisible, backwardDivisible] = await Promise.all([
            assetDivisible(forwardAsset, raw.forward_asset_info ?? raw.give_asset_info),
            assetDivisible(backwardAsset, raw.backward_asset_info ?? raw.get_asset_info),
        ]);
        const forwardAmount = normalizedField(
            raw, 'forward_quantity_normalized', 'forward_quantity', forwardDivisible,
        ) ?? normalizedField(raw, 'give_quantity_normalized', 'give_quantity', forwardDivisible);
        const backwardAmount = normalizedField(
            raw, 'backward_quantity_normalized', 'backward_quantity', backwardDivisible,
        ) ?? normalizedField(raw, 'get_quantity_normalized', 'get_quantity', backwardDivisible);
        const forwardNative = forwardAsset === nativeAsset;
        const backwardNative = backwardAsset === nativeAsset;
        if (forwardNative === backwardNative) return null;
        const payerAddress = forwardNative ? raw.tx0_address : raw.tx1_address;
        const payeeAddress = forwardNative ? raw.tx1_address : raw.tx0_address;
        const coinAmount = forwardNative ? forwardAmount : backwardAmount;
        if (!payerAddress || !payeeAddress || coinAmount == null) return null;
        const rawActionIndex = raw.action_index ?? raw.actionIndex;
        const deadline = partyCoinpayBlockDeadline(
            raw.match_expire_index,
            tipHeight,
            config.protocol === 'dogeparty' ? 60 : 600,
        ) ?? raw.expiration ?? raw.coinpay_expiration ?? null;
        const row = {
            ...raw,
            action_index: id,
            ...(rawActionIndex != null ? { order_match_action_index: String(rawActionIndex) } : {}),
            give_action_index: String(raw.tx1_index ?? raw.give_action_index ?? ''),
            get_action_index: String(raw.tx0_index ?? raw.get_action_index ?? ''),
            order_match_id: id,
            payer_address: payerAddress,
            payee_address: payeeAddress,
            coin_amount: coinAmount,
            coinpay_status: 'pending_coinpay',
            status: 'pending_coinpay',
            settlement_type: 'coinpay',
            give_tick: forwardNative ? '' : forwardAsset,
            give_amount: forwardAmount,
            get_tick: backwardNative ? '' : backwardAsset,
            get_amount: backwardAmount,
            expiration: deadline,
        };
        matchReferences.set(id, row);
        if (rawActionIndex != null) matchReferences.set(String(rawActionIndex), row);
        return row;
    }

    async function orderMatchActionRow(raw) {
        if (!raw || typeof raw !== 'object') return null;
        raw = walletAddressFields(raw, config);
        const id = orderMatchId(raw);
        if (!id) return null;
        const forwardAsset = String(raw.forward_asset ?? raw.give_asset ?? '');
        const backwardAsset = String(raw.backward_asset ?? raw.get_asset ?? '');
        const [forwardDivisible, backwardDivisible] = await Promise.all([
            assetDivisible(forwardAsset, raw.forward_asset_info ?? raw.give_asset_info),
            assetDivisible(backwardAsset, raw.backward_asset_info ?? raw.get_asset_info),
        ]);
        const giveAmount = normalizedField(
            raw, 'forward_quantity_normalized', 'forward_quantity', forwardDivisible,
        ) ?? normalizedField(raw, 'give_quantity_normalized', 'give_quantity', forwardDivisible);
        const getAmount = normalizedField(
            raw, 'backward_quantity_normalized', 'backward_quantity', backwardDivisible,
        ) ?? normalizedField(raw, 'get_quantity_normalized', 'get_quantity', backwardDivisible);
        if (giveAmount == null || getAmount == null) return null;
        const oneNative = (forwardAsset === nativeAsset) !== (backwardAsset === nativeAsset);
        return {
            ...raw,
            action_index: id,
            give_action_index: String(raw.tx1_index ?? raw.give_action_index ?? ''),
            get_action_index: String(raw.tx0_index ?? raw.get_action_index ?? ''),
            give_amount: giveAmount,
            get_amount: getAmount,
            settlement_type: oneNative ? 'coinpay' : 'instant',
            status: actionValidity(raw.status),
        };
    }

    async function dispenserRow(raw, reference) {
        if (!raw || typeof raw !== 'object') return null;
        raw = walletAddressFields(raw, config);
        const asset = String(raw.asset ?? raw.give_asset ?? raw.give_tick ?? '');
        const divisible = await assetDivisible(asset, raw.asset_info);
        const giveAmount = normalizedField(raw, 'give_quantity_normalized', 'give_quantity', divisible)
            ?? String(raw.give_amount ?? '');
        const giveEscrow = normalizedField(raw, 'escrow_quantity_normalized', 'escrow_quantity', divisible)
            ?? String(raw.give_escrow ?? '');
        const giveRemaining = normalizedField(raw, 'give_remaining_normalized', 'give_remaining', divisible)
            ?? String(raw.escrow_remaining ?? '');
        const getAmount = normalizedField(raw, 'satoshirate_normalized', 'satoshirate', true)
            ?? normalizedField(raw, 'mainchainrate_normalized', 'mainchainrate', true)
            ?? String(raw.get_amount ?? '');
        const lifecycle = dispenserLifecycle(raw);
        const actionIndex = reference ?? raw.action_index ?? raw.tx_index ?? raw.tx_hash;
        const row = {
            ...raw,
            action_index: String(actionIndex),
            give_tick: asset,
            give_amount: giveAmount,
            give_escrow: giveEscrow,
            give_remaining: giveRemaining,
            escrow_remaining: giveRemaining,
            get_tick: '',
            get_coin: nativeAsset,
            get_amount: getAmount,
            address: raw.open_address ?? raw.address ?? raw.source,
            status: actionValidity(raw.status),
            current_status: lifecycle,
            state: {
                ...(raw.state && typeof raw.state === 'object' ? raw.state : {}),
                status: lifecycle,
                give_remaining: giveRemaining,
            },
        };
        remember('dispenser', raw, row);
        return row;
    }

    async function mapRows(response, mapper) {
        return (await Promise.all(rowsOf(response).map((row) => mapper(row)))).filter(Boolean);
    }

    async function getOrders(value, type, opts = {}) {
        if (!value) throw new TypeError('getOrders: query is required');
        const params = type === 'address' ? { address: value } : { asset: value };
        const [response, pendingMatches] = await Promise.all([
            query.getOrders({ ...params, ...pageOptions(opts) }),
            type === 'address' && typeof query.getOrderMatches === 'function'
                ? query.getOrderMatches({ address: value, status: 'pending', ...pageOptions(opts) })
                : null,
        ]);
        const waitingOrderHashes = pendingOrderHashes(pendingMatches);
        return listEnvelope(
            response,
            await mapRows(response, (row) => orderRow(row, undefined, waitingOrderHashes)),
            opts,
        );
    }

    async function getMarketOrders(tick1, tick2, address, opts = {}) {
        const params = address ? { address } : { asset1: tick1, asset2: tick2 };
        const [response, pendingMatches] = await Promise.all([
            query.getOrders({ ...params, ...(!address ? { status: 'open' } : {}), ...pageOptions(opts) }),
            address && typeof query.getOrderMatches === 'function'
                ? query.getOrderMatches({ address, status: 'pending', ...pageOptions(opts) })
                : null,
        ]);
        const waitingOrderHashes = pendingOrderHashes(pendingMatches);
        const rows = await mapRows(response, (row) => orderRow(row, undefined, waitingOrderHashes));
        const pair = rows.filter((row) => {
            const give = row.give_tick || row.give_coin;
            const get = row.get_tick || row.get_coin;
            return (give === tick1 && get === tick2) || (give === tick2 && get === tick1);
        }).map((row) => {
            const give = row.give_tick || row.give_coin;
            const sellingBase = give === tick1;
            const price = sellingBase
                ? decimalRatio(row.get_amount, row.give_amount)
                : decimalRatio(row.give_amount, row.get_amount);
            return price ? {
                ...row,
                // Omit block expiry because the market summary reads this field as Unix time.
                state: { ...row.state, expiration: null },
                expiration: null,
                price,
                amount: sellingBase ? row.give_amount : row.get_amount,
                type: sellingBase ? 'sell' : 'buy',
            } : row;
        });
        return listEnvelope(response, pair.filter(isOpen), opts);
    }

    async function marketMatchRow(raw, tick1, tick2) {
        if (!raw || typeof raw !== 'object') return null;
        raw = walletAddressFields(raw, config);
        const giveAsset = String(raw.forward_asset ?? raw.give_asset ?? '');
        const getAsset = String(raw.backward_asset ?? raw.get_asset ?? '');
        if (!((giveAsset === tick1 && getAsset === tick2)
            || (giveAsset === tick2 && getAsset === tick1))) return null;
        const [giveDivisible, getDivisible] = await Promise.all([
            assetDivisible(giveAsset, raw.forward_asset_info ?? raw.give_asset_info),
            assetDivisible(getAsset, raw.backward_asset_info ?? raw.get_asset_info),
        ]);
        const giveAmount = normalizedField(
            raw, 'forward_quantity_normalized', 'forward_quantity', giveDivisible,
        ) ?? normalizedField(raw, 'give_quantity_normalized', 'give_quantity', giveDivisible);
        const getAmount = normalizedField(
            raw, 'backward_quantity_normalized', 'backward_quantity', getDivisible,
        ) ?? normalizedField(raw, 'get_quantity_normalized', 'get_quantity', getDivisible);
        if (giveAmount == null || getAmount == null) return null;
        const restingOrderSellsBase = giveAsset === tick1;
        const price = restingOrderSellsBase
            ? decimalRatio(getAmount, giveAmount)
            : decimalRatio(giveAmount, getAmount);
        if (!price) return null;
        const matchId = orderMatchId(raw);
        return {
            ...raw,
            action_index: String(raw.action_index ?? matchId ?? raw.tx1_index ?? raw.tx0_index ?? ''),
            tx_hash: raw.tx_hash ?? raw.tx1_hash ?? raw.tx0_hash ?? null,
            give_tick: giveAsset,
            get_tick: getAsset,
            give_amount: giveAmount,
            get_amount: getAmount,
            price,
            amount: restingOrderSellsBase ? giveAmount : getAmount,
            type: restingOrderSellsBase ? 'buy' : 'sell',
            // Keep Counterparty's settlement timestamp; it exposes no match-block timestamp.
            timestamp: raw.timestamp ?? raw.block_time ?? blockTimes.get(Number(raw.block_index)) ?? null,
        };
    }

    async function getMarketHistory(tick1, tick2, address, opts = {}) {
        if (typeof query.getOrderMatches !== 'function') return listEnvelope(null, [], opts);
        const response = await query.getOrderMatches({
            asset1: tick1,
            asset2: tick2,
            status: 'completed',
            ...(address ? { address } : {}),
            ...pageOptions(opts),
        });
        await cacheBlockTimes(rowsOf(response));
        let rows = await mapRows(response, (row) => marketMatchRow(row, tick1, tick2));
        if (address) rows = rows.filter((row) => row.tx0_address === address || row.tx1_address === address);
        return listEnvelope(response, rows, opts);
    }

    async function getOrderMatches(value, type, opts = {}) {
        if (!value) throw new TypeError('getOrderMatches: query is required');
        let params;
        if (type === 'block') params = { blockIndex: value };
        else if (type === 'order') params = { orderHash: value };
        else throw new TypeError('getOrderMatches: only block and order queries are supported');
        const response = await query.getOrderMatches({ ...params, ...pageOptions(opts) });
        const rows = await mapRows(response, orderMatchActionRow);
        return listEnvelope(response, rows, opts);
    }

    async function getOrderCancels() {
        // Protocol order rows and details already carry their terminal status.
        return { data: [], total: 0, page: 1, limit: PAGE_LIMIT };
    }

    async function getCoinpayObligations(value, type, opts = {}) {
        if (!value) throw new TypeError('getCoinpayObligations: query is required');
        if (type !== 'address') throw new TypeError('getCoinpayObligations: address query is required');
        if (typeof query.getOrderMatches !== 'function') {
            throw new Error('getOrderMatches is unavailable');
        }
        const [response, tipHeight] = await Promise.all([
            query.getOrderMatches({
                address: value,
                status: 'pending',
                ...pageOptions(opts),
            }),
            deadlineTipHeight(),
        ]);
        const rows = await mapRows(response, (row) => orderMatchRow(row, tipHeight));
        const addressRows = rows.filter((row) => row.payer_address === value || row.payee_address === value);
        return listEnvelope(response, addressRows, opts);
    }

    async function getCoinpayObligationsBatch(addresses, opts = {}) {
        if (!Array.isArray(addresses) || addresses.length === 0) {
            throw new TypeError('getCoinpayObligationsBatch: addresses are required');
        }
        const unique = [...new Set(addresses.map(String))];
        if (unique.length > 20 || unique.some((address) => !address)) {
            throw new TypeError('getCoinpayObligationsBatch: 1 to 20 addresses are required');
        }
        const entries = await Promise.all(unique.map(async (address) => [
            address,
            { coinpay_obligations: await getCoinpayObligations(address, 'address', opts) },
        ]));
        return Object.fromEntries(entries);
    }

    async function getDispensers(value, type, opts = {}) {
        if (!value) throw new TypeError('getDispensers: query is required');
        const params = type === 'token' ? { asset: value } : { address: value };
        const response = await query.getDispensers({ ...params, ...pageOptions(opts) });
        let rows = await mapRows(response, dispenserRow);
        if (type === 'source') rows = rows.filter((row) => String(row.source) === String(value));
        return listEnvelope(response, rows, opts);
    }

    async function readDetail(kind, hash, reference) {
        const method = kind === 'order' ? 'getOrder' : 'getDispenser';
        if (typeof query[method] !== 'function') throw new Error(`${method} is unavailable`);
        const [response, pendingMatches] = await Promise.all([
            query[method]({ hash, verbose: true }),
            kind === 'order' && typeof query.getOrderMatches === 'function'
                ? Promise.resolve(query.getOrderMatches({
                    orderHash: hash,
                    status: 'pending',
                    ...pageOptions(),
                })).catch(() => null)
                : null,
        ]);
        const raw = detailOf(response);
        const row = kind === 'order'
            ? await orderRow(raw, reference, pendingOrderHashes(pendingMatches))
            : await dispenserRow(raw, reference);
        if (!row) throw new Error(`${method} returned no row`);
        return kind === 'order' ? row : { action: row, dispenser: row };
    }

    async function getAction(reference) {
        const key = String(reference);
        if (matchReferences.has(key)) return matchReferences.get(key);
        const known = references.get(key);
        if (known) return readDetail(known.kind, known.hash, known.reference);
        if (!/^[0-9a-f]{64}$/i.test(key)) {
            throw new Error(`No protocol hash is known for action ${key}; load its list first`);
        }
        try {
            return await readDetail('order', key, key);
        } catch (orderError) {
            try {
                return await readDetail('dispenser', key, key);
            } catch {
                throw orderError;
            }
        }
    }

    // Read every open order on the chain (or on one asset) in at most MARKET_ORDER_PAGES pages.
    async function readOpenMarketOrders(tick) {
        const params = { ...(tick ? { asset: tick } : {}), status: 'open', verbose: true };
        if (config.protocol !== 'counterparty') return rowsOf(await query.getOrders(params));
        const rows = [];
        let cursor = null;
        for (let page = 0; page < MARKET_ORDER_PAGES; page += 1) {
            const response = await query.getOrders({
                ...params,
                limit: MARKET_PAGE_SIZE,
                ...(cursor !== null ? { cursor } : {}),
            });
            const pageRows = rowsOf(response);
            rows.push(...pageRows);
            cursor = response?.next_cursor ?? null;
            if (cursor === null || pageRows.length === 0) break;
        }
        return rows;
    }

    // Read one asset's newest completed matches: one Counterparty request, one Dogeparty request per side.
    async function readCompletedMarketMatches(tick) {
        if (!tick || typeof query.getOrderMatches !== 'function') return [];
        const response = await query.getOrderMatches({
            asset: tick,
            status: 'completed',
            verbose: true,
            limit: MARKET_PAGE_SIZE,
            latest: MARKET_PAGE_SIZE,
        });
        return rowsOf(response);
    }

    // Read divisibility for assets the rows do not describe, in one bulk request.
    async function readMarketDivisibility(assets) {
        const unknown = [...new Set(assets)].filter((asset) => !divisibleByAsset.has(asset));
        if (unknown.length === 0 || typeof query.getAssetsInfo !== 'function') return;
        let found = [];
        try {
            found = rowsOf(await query.getAssetsInfo({ assets: unknown }));
        } catch {
            return;
        }
        for (const row of found) {
            if (typeof row?.asset !== 'string') continue;
            divisibleByAsset.set(row.asset, row.divisible === true || row.divisible === 1);
        }
    }

    function matchQuantity(raw, side) {
        const asset = String(raw?.[`${side}_asset`] ?? '');
        const served = raw?.[`${side}_quantity_normalized`];
        if (served !== undefined && served !== null && served !== '') return { asset, amount: String(served) };
        const info = raw?.[`${side}_asset_info`];
        const divisible = typeof info?.divisible === 'boolean' ? info.divisible : divisibleByAsset.get(asset);
        if (divisible === undefined) return { asset, amount: null };
        return { asset, amount: decimalFromAtomic(raw?.[`${side}_quantity`], divisible) };
    }

    // Price a completed match as quote units per base unit, or null when its amounts are unknown.
    function matchPrice(raw, tick1) {
        const forward = matchQuantity(raw, 'forward');
        const backward = matchQuantity(raw, 'backward');
        const [base, quote] = forward.asset === tick1 ? [forward, backward] : [backward, forward];
        if (base.amount === null || quote.amount === null) return null;
        return decimalRatio(quote.amount, base.amount, 12);
    }

    function matchTime(raw) {
        const time = Number(raw?.block_time ?? raw?.timestamp);
        return Number.isSafeInteger(time) && time > 0 ? time : null;
    }

    function hasRemaining(raw) {
        const remaining = String(raw?.give_remaining ?? '').trim();
        if (!/^\d+$/.test(remaining)) return true;
        return BigInt(remaining) > 0n;
    }

    // Give the 24h change as MarketView derives it: last price against the first trade in the window.
    function changeOver24h(matches, tick1, lastPrice) {
        const dayAgo = Math.floor(Date.now() / 1000) - 86_400;
        let first = null;
        let firstTime = Infinity;
        for (const raw of matches) {
            const time = matchTime(raw);
            if (time === null || time < dayAgo || time >= firstTime) continue;
            const price = matchPrice(raw, tick1);
            if (price === null) continue;
            first = price;
            firstTime = time;
        }
        if (first === null || Number(first) <= 0) return undefined;
        const change = ((Number(lastPrice) - Number(first)) / Number(first)) * 100;
        return Number.isFinite(change) ? change.toFixed(2) : undefined;
    }

    // List the pairs with resting orders or recent trades; prices only for a picked asset.
    // (orders: capped pages; matches: one newest page per side; Dogeparty divisibility: one.)
    async function getMarkets(tick) {
        const scope = typeof tick === 'string' && tick.trim() ? tick.trim() : null;
        const [orders, matches] = await Promise.all([
            readOpenMarketOrders(scope),
            readCompletedMarketMatches(scope),
        ]);
        const pairs = new Map();
        const pairFor = (a, b) => {
            if (!a || !b || a === b) return null;
            if (scope && a !== scope && b !== scope) return null;
            const { tick1, tick2 } = orientPair(a, b);
            const key = `${tick1}/${tick2}`;
            if (!pairs.has(key)) {
                pairs.set(key, { name: key, tick1, tick2, order_count: 0, depth: 0, matches: [] });
            }
            return pairs.get(key);
        };
        for (const raw of orders) {
            if (protocolStatus(raw?.status) !== 'open' || !hasRemaining(raw)) continue;
            const pair = pairFor(String(raw?.give_asset ?? ''), String(raw?.get_asset ?? ''));
            if (!pair) continue;
            pair.order_count += 1;
            pair.depth += 1;
        }
        for (const raw of matches) {
            if (protocolStatus(raw?.status) !== 'completed') continue;
            const pair = pairFor(String(raw?.forward_asset ?? ''), String(raw?.backward_asset ?? ''));
            if (pair) pair.matches.push(raw);
        }
        const newestFirst = (a, b) => (Number(b?.block_index) || 0) - (Number(a?.block_index) || 0)
            || (Number(b?.tx1_index) || 0) - (Number(a?.tx1_index) || 0);
        const lastMatches = [...pairs.values()]
            .map((pair) => pair.matches.sort(newestFirst)[0])
            .filter(Boolean);
        await readMarketDivisibility(lastMatches.flatMap((raw) => (
            ['forward', 'backward']
                .filter((side) => raw?.[`${side}_quantity_normalized`] == null
                    && typeof raw?.[`${side}_asset_info`]?.divisible !== 'boolean')
                .map((side) => String(raw?.[`${side}_asset`] ?? ''))
        )).filter(Boolean));
        const markets = [...pairs.values()].map(({ matches: pairMatches, ...pair }) => {
            const lastPrice = pairMatches.length > 0 ? matchPrice(pairMatches[0], pair.tick1) : null;
            if (lastPrice === null) return pair;
            const change = changeOver24h(pairMatches, pair.tick1, lastPrice);
            return {
                ...pair,
                last_price: lastPrice,
                ...(change !== undefined ? { change_24h: change } : {}),
            };
        });
        return markets.sort((a, b) => b.depth - a.depth || a.name.localeCompare(b.name));
    }

    async function getMarket(tick1, tick2) {
        const orders = await getMarketOrders(tick1, tick2);
        return { tick1, tick2, order_count: orders.data.length, depth: orders.data.length };
    }

    async function getOrderbook(tick1, tick2) {
        const orders = (await getMarketOrders(tick1, tick2)).data;
        const bids = [];
        const asks = [];
        for (const row of orders) {
            const give = row.give_tick || row.give_coin;
            if (give === tick1) {
                const price = decimalRatio(row.get_amount, row.give_amount);
                if (price) asks.push([price, row.give_remaining]);
            } else {
                const price = decimalRatio(row.give_amount, row.get_amount);
                if (price) bids.push([price, row.get_remaining]);
            }
        }
        return { bids, asks };
    }

    return Object.freeze({
        getAction,
        getCoinpayObligations,
        getCoinpayObligationsBatch,
        getDispensers,
        getMarket,
        getMarketHistory,
        getMarketOrders,
        getMarkets,
        getOrderbook,
        getOrderCancels,
        getOrderMatches,
        getOrders,
    });
}
