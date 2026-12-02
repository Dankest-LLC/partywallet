// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

const DEFAULT_TIMEOUT_MS = 15_000;
const DOGEPARTY_RPC_AUTHORIZATION = 'Basic cnBjOnJwYw==';

function trimServer(value) {
    return String(value || '').replace(/\/+$/, '');
}

async function requestJson(fetchImpl, url, init, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetchImpl(url, { ...init, signal: controller.signal });
        if (!response.ok) throw new Error(`preference read returned HTTP ${response.status}`);
        return await response.json();
    } finally {
        clearTimeout(timer);
    }
}

async function firstSuccessful(servers, read) {
    let lastError;
    for (const server of servers) {
        try {
            return await read(server);
        } catch (error) {
            lastError = error;
        }
    }
    throw lastError instanceof Error ? lastError : new Error('preference read has no protocol server');
}

function optionNumber(value) {
    const number = Number(value);
    return Number.isSafeInteger(number) && number >= 0 ? number : null;
}

function counterpartyOption(payload) {
    const result = payload?.result ?? payload?.data ?? payload;
    const row = Array.isArray(result) ? result[0] : result;
    if (row === null || row === undefined) return null;
    if (typeof row !== 'object') return optionNumber(row);
    for (const key of ['address_options', 'options', 'value']) {
        const option = optionNumber(row[key]);
        if (option !== null) return option;
    }
    throw new Error('Counterparty address options returned an unrecognized response');
}

function rpcRows(payload) {
    if (payload?.error) {
        throw new Error(String(payload.error.message || 'Dogeparty address options request failed'));
    }
    const result = payload?.result ?? payload;
    if (!Array.isArray(result)) {
        throw new Error('Dogeparty broadcasts returned an unrecognized response');
    }
    return result;
}

function rowOrder(row) {
    for (const key of ['tx_index', 'message_index', 'block_index']) {
        const value = Number(row?.[key]);
        if (Number.isSafeInteger(value)) return value;
    }
    return -1;
}

function dogepartyOption(payload, address) {
    const rows = rpcRows(payload)
        .filter((row) => row && typeof row === 'object')
        .filter((row) => !row.source || row.source === address)
        .filter((row) => !row.status || String(row.status).toLowerCase() === 'valid')
        .map((row) => ({ row, match: /^options\s+(\d+)$/i.exec(String(row.text || '').trim()) }))
        .filter(({ match }) => match)
        .sort((left, right) => rowOrder(right.row) - rowOrder(left.row));
    return rows.length > 0 ? optionNumber(rows[0].match[1]) : null;
}

function preferenceRows(option) {
    if (option === null) return [];
    return [{
        status: 'valid',
        action_index: 0,
        fee_preference: 2,
        require_memo: option & 1,
        dispenser_preference: 1,
    }];
}

async function counterpartyPreferenceRows({ query, address, fetchImpl, timeoutMs }) {
    const encoded = encodeURIComponent(address);
    const payload = await firstSuccessful(query.servers || [], (server) => requestJson(
        fetchImpl,
        `${trimServer(server)}/v2/addresses/${encoded}/options`,
        { headers: { accept: 'application/json' } },
        timeoutMs,
    ));
    return preferenceRows(counterpartyOption(payload));
}

async function dogepartyPreferenceRows({ query, address, fetchImpl, timeoutMs }) {
    const payload = await firstSuccessful(query.nodeUrls || [], (server) => requestJson(
        fetchImpl,
        server,
        {
            method: 'POST',
            headers: {
                authorization: DOGEPARTY_RPC_AUTHORIZATION,
                'content-type': 'application/json',
            },
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'partywallet-address-preferences',
                method: 'get_broadcasts',
                params: {
                    filters: { field: 'source', op: '==', value: address },
                    order_by: 'tx_index',
                    order_dir: 'DESC',
                },
            }),
        },
        timeoutMs,
    ));
    return preferenceRows(dogepartyOption(payload, address));
}

export function createPartyAddressPreferenceMethods({ config, query, normalizeAddress, fetch, timeoutMs }) {
    return {
        async getAddresses(address, type) {
            if (type !== 'address') {
                throw new TypeError('getAddresses: PartyWallet supports only address preference reads');
            }
            const protocolAddress = normalizeAddress(String(address || '').trim());
            if (!protocolAddress) throw new TypeError('getAddresses: address is required');
            if (typeof fetch !== 'function') throw new TypeError('getAddresses: fetch is required');
            const configuredTimeout = timeoutMs ?? query.timeoutMs;
            const requestTimeoutMs = Number.isInteger(configuredTimeout) && configuredTimeout > 0
                ? configuredTimeout
                : DEFAULT_TIMEOUT_MS;
            const args = { query, address: protocolAddress, fetchImpl: fetch, timeoutMs: requestTimeoutMs };
            return config.protocol === 'counterparty'
                ? counterpartyPreferenceRows(args)
                : dogepartyPreferenceRows(args);
        },
    };
}
