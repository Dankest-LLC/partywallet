// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createServer } from 'node:http';
import { once } from 'node:events';

import { bitcoinDescriptors } from '../../../packages/core/src/registry/descriptors/bitcoin.js';

export const STUB_CHAIN_ID = 'bitcoin-regtest';
export const STUB_COIN = 'RBTC';
export const STUB_TICK = 'BTC';
export const STUB_BALANCE = '12.34567891';

const descriptor = bitcoinDescriptors.find(({ id }) => id === STUB_CHAIN_ID);
const responseHeaders = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'content-type': 'application/json',
};

function json(response, body, statusCode = 200) {
    response.writeHead(statusCode, responseHeaders);
    response.end(JSON.stringify(body));
}

async function requestBody(request) {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    if (chunks.length === 0) return null;
    try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
        return null;
    }
}

function statusBody() {
    return {
        available: { [STUB_COIN]: true },
        supported: { [STUB_COIN]: true },
        stale: { [STUB_COIN]: false },
        last_block: { [STUB_COIN]: 100 },
        last_block_time: { [STUB_COIN]: Math.floor(Date.now() / 1000) },
        decoder_lag_blocks: { [STUB_COIN]: 0 },
        tip_age_seconds: { [STUB_COIN]: 0 },
        replica_halted: { [STUB_COIN]: false },
    };
}

function balanceEntry(confirmed = STUB_BALANCE) {
    return {
        balances: { total: 0, data: [] },
        address: { balances: { confirmed, pending: '0', received: confirmed } },
        error: null,
    };
}

export async function startStubEndpoints() {
    const requests = [];
    const server = createServer(async (request, response) => {
        const url = new URL(request.url, 'http://127.0.0.1');
        const body = await requestBody(request);
        requests.push({ method: request.method, pathname: url.pathname, body });

        if (url.pathname.startsWith('/unreachable')) {
            request.socket.destroy();
            return;
        }
        if (request.method === 'OPTIONS') {
            response.writeHead(204, responseHeaders);
            response.end();
            return;
        }
        if (request.method === 'GET' && url.pathname === '/api/v1/chain-registry') {
            json(response, {
                schema_version: 1,
                generatedAt: new Date().toISOString(),
                descriptors: [descriptor],
            });
            return;
        }
        if (request.method === 'GET' && /(?:\/api)?\/status$/.test(url.pathname)) {
            json(response, url.pathname === '/status'
                ? { tracker_reachable: true, tracker_synced: true, tracker_lag: 0 }
                : statusBody());
            return;
        }
        if (request.method === 'GET' && /\/api\/(?:available-coins|available)$/.test(url.pathname)) {
            json(response, statusBody());
            return;
        }
        if (request.method === 'POST' && url.pathname === `/${STUB_COIN}/api/balances`) {
            const addresses = Array.isArray(body?.addresses) ? body.addresses : [];
            json(response, Object.fromEntries(addresses.map((address, index) => [
                address,
                balanceEntry(index === 0 ? STUB_BALANCE : '0'),
            ])));
            return;
        }
        if (request.method === 'GET' && url.pathname.startsWith(`/${STUB_COIN}/api/address/`)) {
            json(response, balanceEntry().address);
            return;
        }
        if (request.method === 'GET' && url.pathname.startsWith(`/${STUB_COIN}/api/balances/`)) {
            json(response, { total: 0, data: [] });
            return;
        }
        if (request.method === 'POST' && body?.method === 'ping') {
            json(response, { jsonrpc: '2.0', id: body.id ?? 1, result: true });
            return;
        }
        json(response, { error: 'not found' }, 404);
    });

    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    const origin = `http://127.0.0.1:${address.port}`;

    return {
        explorerUrl: origin,
        encoderUrl: origin,
        hubUrl: origin,
        unreachableUrl: `${origin}/unreachable`,
        requests,
        async close() {
            server.closeAllConnections();
            server.close();
            await once(server, 'close');
        },
    };
}
