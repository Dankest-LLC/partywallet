// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { walletToDogepartyAddress } from '../../../protocol-dogeparty/src/addressVersion.ts';

const DEFAULT_PAGE_SIZE = 100;
const MAX_COUNTERPARTY_PAGES = 100;
const COUNTERPARTY_PAGE_CACHE_MS = 10_000;
const BOOKKEEPING_EVENTS = new Set(['NEW_TRANSACTION', 'CREDIT', 'DEBIT']);

const SHARED_HISTORY_ACTION_TYPE_OPTIONS = Object.freeze([
    Object.freeze({ id: 'cancel', label: 'Cancel' }),
    Object.freeze({ id: 'burn', label: 'Burn' }),
]);

const COUNTERPARTY_HISTORY_ACTION_TYPE_OPTIONS = Object.freeze([
    Object.freeze({ id: 'btcpay', label: 'BTCpay' }),
    ...SHARED_HISTORY_ACTION_TYPE_OPTIONS,
    Object.freeze({ id: 'fairminter', label: 'Fairminter' }),
    Object.freeze({ id: 'fairmint', label: 'Fair mint' }),
    Object.freeze({ id: 'attach', label: 'Attach' }),
    Object.freeze({ id: 'detach', label: 'Detach' }),
]);

const DOGEPARTY_HISTORY_ACTION_TYPE_OPTIONS = Object.freeze([
    Object.freeze({ id: 'dogepay', label: 'DOGEpay' }),
    ...SHARED_HISTORY_ACTION_TYPE_OPTIONS,
]);

export const PARTY_HISTORY_FEATURES = Object.freeze({
    allDatesByDefault: true,
    links: false,
    multisig: false,
    xchainExplorer: false,
});

export function partyHistoryActionTypeOptions(chainIds) {
    const options = [];
    const seen = new Set();
    for (const chainId of chainIds || []) {
        const protocolOptions = String(chainId).startsWith('bitcoin-')
            ? COUNTERPARTY_HISTORY_ACTION_TYPE_OPTIONS
            : String(chainId).startsWith('dogecoin-')
                ? DOGEPARTY_HISTORY_ACTION_TYPE_OPTIONS
                : [];
        for (const option of protocolOptions) {
            if (seen.has(option.id)) continue;
            seen.add(option.id);
            options.push(option);
        }
    }
    return options;
}

function rowsOf(payload) {
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.result)) return payload.result;
    if (Array.isArray(payload?.data)) return payload.data;
    return [];
}

function objectOf(value) {
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function normalizedName(value) {
    return String(value || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
}

function canonicalAction(value) {
    const original = normalizedName(value);
    const plural = {
        SENDS: 'SEND',
        ISSUANCES: 'ISSUANCE',
        ORDERS: 'ORDER',
        DISPENSERS: 'DISPENSER',
        DISPENSES: 'DISPENSE',
        BURNS: 'BURN',
        DIVIDENDS: 'DIVIDEND',
        BROADCASTS: 'BROADCAST',
        BTC_PAYS: 'BTC_PAY',
        DOGE_PAYS: 'DOGE_PAY',
        CANCELS: 'CANCEL',
        FAIRMINTERS: 'FAIRMINTER',
        FAIRMINTS: 'FAIRMINT',
        ATTACHES: 'ATTACH',
        DETACHES: 'DETACH',
    };
    const name = plural[original] || original;
    if (!name) return 'ACTION';
    if (['SEND', 'ENHANCED_SEND', 'MPMA_SEND', 'CREDIT', 'DEBIT', 'BTC_PAY', 'DOGE_PAY'].includes(name)) return 'SEND';
    if (['ISSUANCE', 'ASSET_ISSUANCE'].includes(name)) return 'ISSUE';
    if (['OPEN_ORDER', 'ORDER'].includes(name)) return 'ORDER';
    if (['ORDER_MATCH', 'ORDER_MATCHED', 'ORDER_FILL', 'ORDER_FILLED'].includes(name)) return 'ORDER_MATCH';
    if (['ORDER_CANCEL', 'ORDER_CANCELLED', 'CANCEL_ORDER'].includes(name)) return 'ORDER_CANCEL';
    if (['NEW_FAIRMINTER', 'FAIRMINTER_UPDATE'].includes(name)) return 'FAIRMINTER';
    if (name === 'NEW_FAIRMINT') return 'FAIRMINT';
    if (name === 'ATTACH_TO_UTXO') return 'ATTACH';
    if (name === 'DETACH_FROM_UTXO') return 'DETACH';
    if (['OPEN_DISPENSER', 'DISPENSER'].includes(name)) return 'DISPENSER';
    if (['DISPENSE', 'DISPENSER_DISPENSE'].includes(name)) return 'DISPENSE';
    // A Counterparty proof-of-burn is not a token destroy; keep its own name so it reads as Burn.
    if (name === 'BURN') return 'BURN';
    if (name === 'DESTRUCTION') return 'DESTROY';
    return name;
}

function eventName(row) {
    return normalizedName(row?.event ?? row?.tx_type ?? row?.type ?? row?.category);
}

function isBookkeeping(row) {
    const name = eventName(row);
    return BOOKKEEPING_EVENTS.has(name) || name.endsWith('_UPDATE');
}

function primaryEvent(events) {
    return events.find((row) => !isBookkeeping(row))
        || events.find((row) => ['CREDIT', 'DEBIT'].includes(eventName(row)))
        || events[0];
}

function groupedByTransaction(rows) {
    const groups = new Map();
    rows.forEach((row, position) => {
        if (!row || typeof row !== 'object') return;
        const txHash = String(row.tx_hash ?? row.txHash ?? '');
        const fallback = row.event_index ?? row.action_index ?? position;
        const key = txHash || `event:${fallback}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
    });
    return [...groups.values()];
}

function atomicDecimal(value, decimals) {
    const match = /^(-?)(\d+)$/.exec(String(value ?? '').trim());
    if (!match) return null;
    if (decimals === 0) return `${match[1]}${BigInt(match[2]).toString()}`;
    const padded = match[2].padStart(decimals + 1, '0');
    const whole = padded.slice(0, -decimals);
    const fraction = padded.slice(-decimals).replace(/0+$/, '');
    return `${match[1]}${whole}${fraction ? `.${fraction}` : ''}`;
}

function counterpartyAmount(params, action) {
    const normalized = params.quantity_normalized ?? params.amount_normalized
        ?? params.give_quantity_normalized ?? params.give_amount_normalized;
    if (normalized != null && String(normalized).trim() !== '') return String(normalized);
    const value = params.quantity ?? params.amount ?? params.give_quantity ?? params.give_amount
        ?? params.btc_amount ?? params.doge_amount;
    if (value == null) return '';
    if (action !== 'SEND') return String(value);
    const asset = String(params.asset ?? params.give_asset ?? '').toUpperCase();
    const divisible = params.asset_info?.divisible ?? params.divisible;
    const decimals = divisible === true || params.btc_amount != null || params.doge_amount != null
        || ['BTC', 'XCP'].includes(asset) ? 8 : 0;
    return atomicDecimal(value, decimals) ?? String(value);
}

function directionFields(events, primary, address) {
    const params = objectOf(primary?.params);
    let source = String(primary?.source ?? params.source ?? '');
    let destination = String(primary?.destination ?? params.destination ?? params.address ?? '');
    let direction = primary?.direction === 'in' || primary?.direction === 'out'
        ? primary.direction
        : null;
    for (const row of events) {
        const details = objectOf(row?.params);
        const name = eventName(row);
        const eventAddress = String(details.address ?? details.utxo_address ?? '');
        if (name === 'DEBIT' && eventAddress === address) {
            source ||= address;
            direction = 'out';
        }
        if (name === 'CREDIT' && eventAddress === address) {
            destination ||= address;
            direction ||= 'in';
        }
    }
    if (direction === 'out') source ||= address;
    if (direction === 'in') destination ||= address;
    return { source, destination, direction };
}

function syntheticIdentity(row, action, position) {
    const parts = [
        row?.tx_hash ?? row?.txHash,
        action,
        row?.asset ?? row?.tick,
        row?.direction,
        row?.block_index ?? row?.blockIndex,
    ].map((value) => String(value ?? '')).filter(Boolean);
    return parts.length > 0 ? parts.join(':') : `party-history:${position}`;
}

function mapCounterpartyGroup(events, address, position, confirmed) {
    const primary = primaryEvent(events);
    if (!primary) return null;
    const params = objectOf(primary.params);
    const action = canonicalAction(eventName(primary));
    const parties = directionFields(events, primary, address);
    const tick = String(params.asset ?? params.give_asset ?? (eventName(primary) === 'BTC_PAY' ? 'BTC' : ''));
    const amount = counterpartyAmount(params, action);
    const actionIndex = primary.event_index ?? primary.action_index ?? primary.eventIndex;
    const raw = {
        ...primary,
        ...params,
        action,
        source: parties.source,
        destination: parties.destination,
        ...(tick ? { tick } : {}),
        ...(amount ? { amount } : {}),
        confirmed,
        party_protocol: 'counterparty',
        protocol_event: eventName(primary),
        protocol_event_count: events.length,
    };
    const identity = actionIndex ?? syntheticIdentity(primary, action, position);
    return {
        ...raw,
        action_index: identity,
        ...(actionIndex == null ? { synthetic_action_index: true } : {}),
        block_index: primary.block_index ?? primary.blockIndex ?? params.block_index ?? 0,
        timestamp: primary.timestamp ?? primary.block_time ?? primary.blockTime ?? params.block_time ?? 0,
        tx_hash: String(primary.tx_hash ?? primary.txHash ?? ''),
    };
}

function mapDogepartyRow(row, address, position, confirmed) {
    if (!row || typeof row !== 'object') return null;
    const mappedAction = canonicalAction(eventName(row));
    const hasDirection = row.direction === 'in' || row.direction === 'out'
        || Boolean(row.source ?? row.from ?? row.destination ?? row.to);
    const action = mappedAction === 'SEND' && !hasDirection ? 'TRANSFER' : mappedAction;
    const source = String(row.source ?? row.from ?? (row.direction === 'out' ? address : ''));
    const destination = String(row.destination ?? row.to ?? (row.direction === 'in' ? address : ''));
    const tick = String(row.tick ?? row.asset ?? (action === 'SEND' && row.native === true ? 'DOGE' : ''));
    const amount = row.amount ?? row.quantity ?? '';
    const actionIndex = row.action_index ?? row.event_index ?? row.actionIndex;
    const identity = actionIndex ?? syntheticIdentity(row, action, position);
    return {
        ...row,
        action,
        action_index: identity,
        ...(actionIndex == null ? { synthetic_action_index: true } : {}),
        block_index: row.block_index ?? row.blockIndex ?? 0,
        timestamp: row.timestamp ?? row.block_time ?? row.blockTime ?? 0,
        tx_hash: String(row.tx_hash ?? row.txHash ?? ''),
        source,
        destination,
        ...(tick ? { tick } : {}),
        ...(amount !== '' ? { amount: String(amount) } : {}),
        confirmed,
        party_protocol: 'dogeparty',
        protocol_event: eventName(row),
    };
}

function pendingData(action, row) {
    if (row?.data != null && String(row.data) !== '') return String(row.data);
    if (action !== 'SEND') return action;
    const tick = String(row?.tick ?? row?.asset ?? '');
    const amount = String(row?.amount ?? row?.quantity ?? '');
    const destination = String(row?.destination ?? row?.to ?? '');
    return tick && amount ? `SEND|0|${tick}|${amount}|${destination}|` : action;
}

function pendingRow(row, address, position, protocol) {
    if (!row || typeof row !== 'object') return null;
    const params = objectOf(row.params);
    const flat = { ...row, ...params };
    const action = canonicalAction(eventName(row));
    const parties = directionFields([row], flat, address);
    const tick = String(flat.tick ?? flat.asset ?? '');
    const amount = protocol === 'counterparty'
        ? counterpartyAmount(flat, action)
        : String(flat.amount ?? flat.quantity ?? '');
    const destination = parties.destination || (flat.direction === 'in' ? address : '');
    const source = parties.source || (flat.direction === 'out' ? address : '');
    return {
        tx_hash: String(flat.tx_hash ?? flat.txHash ?? syntheticIdentity(flat, action, position)),
        source,
        action,
        party_protocol: protocol,
        data: pendingData(action, { ...flat, tick, amount, destination }),
        first_seen: flat.first_seen ?? flat.timestamp ?? null,
        destinations: destination ? [destination] : [],
    };
}

function pageEnvelope(rows, opts, extra = {}) {
    const requestedLimit = Number(opts?.limit);
    const pageSize = Number.isInteger(requestedLimit) && requestedLimit > 0
        ? requestedLimit
        : DEFAULT_PAGE_SIZE;
    const page = Number.isInteger(Number(opts?.page)) && Number(opts.page) > 0 ? Number(opts.page) : 1;
    const start = (page - 1) * pageSize;
    return {
        data: rows.slice(start, start + pageSize),
        total: rows.length,
        ...extra,
    };
}

async function readCounterpartyEvents(query, address, opts) {
    const explicitLimit = Number.isInteger(Number(opts?.limit)) && Number(opts.limit) > 0;
    const probeLimit = explicitLimit && opts?.page == null;
    const queryOpts = { ...(opts || {}) };
    delete queryOpts.page;
    const pageSize = explicitLimit ? Number(opts.limit) : DEFAULT_PAGE_SIZE;
    queryOpts.limit = pageSize;
    queryOpts.verbose = true;
    const all = [];
    const cursors = new Set();
    let cursor = queryOpts.cursor;
    let truncated = false;
    for (let page = 0; page < MAX_COUNTERPARTY_PAGES; page += 1) {
        const params = { ...queryOpts, address, ...(cursor == null ? {} : { cursor }) };
        const response = cursor == null || typeof query.getHistoryPage !== 'function'
            ? await query.getHistory(params)
            : await query.getHistoryPage(params);
        all.push(...rowsOf(response));
        const next = response?.next_cursor ?? null;
        if (probeLimit || next == null) return { rows: all, truncated: false };
        const key = String(next);
        if (cursors.has(key)) return { rows: all, truncated: true };
        cursors.add(key);
        cursor = next;
    }
    truncated = true;
    return { rows: all, truncated };
}

export function mapCounterpartyHistory(response, address, { confirmed = true } = {}) {
    return groupedByTransaction(rowsOf(response))
        .map((events, position) => mapCounterpartyGroup(events, address, position, confirmed))
        .filter(Boolean);
}

export function mapDogepartyHistory(response, address, { confirmed = true } = {}) {
    return rowsOf(response)
        .map((row, position) => mapDogepartyRow(row, address, position, confirmed))
        .filter(Boolean);
}

export function mapPartyMempool(response, address, protocol) {
    const groups = protocol === 'counterparty'
        ? groupedByTransaction(rowsOf(response)).map(primaryEvent)
        : rowsOf(response);
    return groups
        .map((row, position) => pendingRow(row, address, position, protocol))
        .filter(Boolean);
}

export function createPartyHistoryMethods(query, protocol) {
    if (!query || typeof query.getHistory !== 'function') {
        throw new TypeError('createPartyHistoryMethods: query.getHistory is required');
    }
    if (protocol !== 'counterparty' && protocol !== 'dogeparty') {
        throw new TypeError('createPartyHistoryMethods: protocol must be counterparty or dogeparty');
    }
    const counterpartyPages = new Map();
    const counterpartyEvents = (address, opts) => {
        const probe = Number.isInteger(Number(opts?.limit)) && Number(opts.limit) > 0
            && opts?.page == null;
        if (probe || opts?.signal) return readCounterpartyEvents(query, address, opts);
        const key = JSON.stringify([
            address,
            opts?.limit ?? null,
            opts?.cursor ?? null,
        ]);
        const cached = counterpartyPages.get(key);
        if (cached && Date.now() - cached.at < COUNTERPARTY_PAGE_CACHE_MS) return cached.read;
        const read = readCounterpartyEvents(query, address, opts);
        counterpartyPages.set(key, { at: Date.now(), read });
        read.catch(() => {
            if (counterpartyPages.get(key)?.read === read) counterpartyPages.delete(key);
        });
        return read;
    };
    const queryAddress = (address) => protocol === 'dogeparty'
        ? walletToDogepartyAddress(address)
        : address;
    return {
        async getHistory(address, opts = {}) {
            if (protocol === 'counterparty') {
                const result = await counterpartyEvents(address, opts);
                const mapped = mapCounterpartyHistory(result.rows, address);
                return pageEnvelope(mapped, opts, result.truncated ? { truncated: true } : {});
            }
            const response = await query.getHistory({ address: queryAddress(address) });
            const confirmed = response?.confirmed ?? response;
            const mapped = mapDogepartyHistory(confirmed, address);
            return pageEnvelope(mapped, opts, response?.truncated ? { truncated: true } : {});
        },
        async getUnconfirmed(address, opts = {}) {
            const response = typeof query.getMempool === 'function'
                ? await query.getMempool({ ...opts, address: queryAddress(address) })
                : { data: [] };
            return { data: mapPartyMempool(response, address, protocol) };
        },
    };
}
