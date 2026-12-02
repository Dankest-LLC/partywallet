// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createPartyMarketMethods } from '../../../../packages/party/src/sdk/markets.js';
import { CounterpartyQueryClient } from '../../../../packages/protocol-counterparty/src/query.ts';
import { DogepartyQueryClient } from '../../../../packages/protocol-dogeparty/src/query.ts';
import { normalizeMarket } from '../../../../packages/core/src/market/marketRow.js';

const BTC_CONFIG = Object.freeze({ protocol: 'counterparty', nativeAsset: 'BTC', protocolAsset: 'XCP' });
const DOGE_CONFIG = Object.freeze({
    protocol: 'dogeparty', networkKind: 'regtest', nativeAsset: 'DOGE', protocolAsset: 'XDP',
});
const NOW = 1_800_000_000;
const HASH_A = 'aa'.repeat(32);
const HASH_B = 'bb'.repeat(32);

afterEach(() => {
    vi.useRealTimers();
});

// Build a Counterparty v2 verbose order row as the API serves it.
function cpOrder(index, give, get, overrides = {}) {
    return {
        tx_index: index,
        tx_hash: index.toString(16).padStart(64, '0'),
        block_index: 200 + index,
        give_asset: give,
        give_quantity: 100_000_000,
        give_remaining: 100_000_000,
        get_asset: get,
        get_quantity: 1_000_000,
        get_remaining: 1_000_000,
        status: 'open',
        give_asset_info: { divisible: true },
        get_asset_info: { divisible: true },
        give_quantity_normalized: '1.00000000',
        get_quantity_normalized: '0.01000000',
        ...overrides,
    };
}

// Build a Counterparty v2 verbose completed match: the token side bought or sold for BTC.
function cpMatch(blockIndex, blockTime, tokenAmount, btcAmount, tokenForward = true) {
    const token = { asset: 'PWCPSVN', normalized: tokenAmount, info: { divisible: true } };
    const btc = { asset: 'BTC', normalized: btcAmount, info: { divisible: true } };
    const [forward, backward] = tokenForward ? [token, btc] : [btc, token];
    return {
        tx0_hash: HASH_A,
        tx1_hash: HASH_B,
        tx1_index: blockIndex,
        block_index: blockIndex,
        block_time: blockTime,
        forward_asset: forward.asset,
        forward_quantity: 1,
        forward_quantity_normalized: forward.normalized,
        forward_asset_info: forward.info,
        backward_asset: backward.asset,
        backward_quantity: 1,
        backward_quantity_normalized: backward.normalized,
        backward_asset_info: backward.info,
        status: 'completed',
    };
}

function counterpartyMarkets(routes) {
    const fetch = vi.fn(async (input) => {
        const url = new URL(String(input));
        const body = routes(url);
        return Response.json(body ?? { result: [], result_count: 0, next_cursor: null });
    });
    const client = new CounterpartyQueryClient({
        servers: ['https://counterparty.example'],
        explorers: [],
        fetch,
    });
    return { fetch, markets: createPartyMarketMethods(client, BTC_CONFIG) };
}

function dogepartyMarkets(handlers) {
    const fetch = vi.fn(async (_url, init) => {
        const request = JSON.parse(String(init.body));
        const result = handlers[request.method]?.(request.params) ?? [];
        return Response.json({ jsonrpc: '2.0', id: request.id, result });
    });
    const client = new DogepartyQueryClient({
        nodeUrls: ['https://dogeparty.example/rpc/'],
        explorerUrls: [],
        nativeBalanceSources: [],
        fetch,
    });
    return { fetch, markets: createPartyMarketMethods(client, DOGE_CONFIG) };
}

function filterValue(params, field) {
    const filters = Array.isArray(params?.filters) ? params.filters : [params?.filters];
    return filters.find((filter) => filter?.field === field)?.value;
}

describe('PartyWallet Exchange list (getMarkets)', () => {
    it('lists Counterparty pairs for a picked asset from one orders and one matches read', async () => {
        vi.useFakeTimers({ now: NOW * 1000, toFake: ['Date'] });
        const { fetch, markets } = counterpartyMarkets((url) => {
            if (url.pathname === '/v2/assets/BTC/orders') {
                return {
                    result: [
                        cpOrder(1, 'PWCPSVN', 'BTC'),
                        cpOrder(2, 'BTC', 'PWCPSVN'),
                        // A filled order still reads open on Counterparty; it is not depth.
                        cpOrder(3, 'BTC', 'PWCPSVN', { give_remaining: 0 }),
                        cpOrder(4, 'PWCPFIVE', 'BTC'),
                        cpOrder(5, 'XCP', 'BTC'),
                    ],
                    result_count: 5,
                    next_cursor: null,
                };
            }
            if (url.pathname === '/v2/assets/BTC/matches') {
                return {
                    result: [
                        cpMatch(217, NOW - 600, '8.00000000', '0.00080000'),
                        cpMatch(214, NOW - 3_600, '2.00000000', '0.00010000', false),
                        cpMatch(100, NOW - 200_000, '1.00000000', '0.00000001'),
                    ],
                    result_count: 3,
                    next_cursor: null,
                };
            }
            return null;
        });

        const rows = await markets.getMarkets('BTC');

        const urls = fetch.mock.calls.map(([input]) => new URL(String(input)));
        expect(urls.map((url) => url.pathname).sort()).toEqual([
            '/v2/assets/BTC/matches',
            '/v2/assets/BTC/orders',
        ]);
        const orders = urls.find((url) => url.pathname.endsWith('/orders'));
        expect(orders.searchParams.get('status')).toBe('open');
        expect(orders.searchParams.get('limit')).toBe('1000');
        const matches = urls.find((url) => url.pathname.endsWith('/matches'));
        expect(matches.searchParams.get('status')).toBe('completed');

        expect(rows.map(({ name, depth }) => [name, depth])).toEqual([
            ['PWCPSVN/BTC', 2],
            ['PWCPFIVE/BTC', 1],
            ['XCP/BTC', 1],
        ]);
        const svn = rows.find((row) => row.name === 'PWCPSVN/BTC');
        // Newest trade 0.0008 BTC for 8 tokens; first trade in 24h 0.00005 BTC each.
        expect(svn.last_price).toBe('0.0001');
        expect(svn.change_24h).toBe('100.00');
        expect(rows.find((row) => row.name === 'XCP/BTC').last_price).toBeUndefined();
        expect(normalizeMarket(svn)).toMatchObject({
            tick1: 'PWCPSVN', tick2: 'BTC', lastPrice: '0.0001', change24h: '100.00', depth: 2,
        });
    });

    it('keeps the Counterparty read count fixed as the order book and trade history grow', async () => {
        const readsFor = async (count) => {
            const { fetch, markets } = counterpartyMarkets((url) => {
                if (url.pathname === '/v2/assets/BTC/orders') {
                    return {
                        result: Array.from({ length: count }, (_, i) => cpOrder(i + 1, `PWTOKEN${i}`, 'BTC')),
                        result_count: count,
                        next_cursor: null,
                    };
                }
                if (url.pathname === '/v2/assets/BTC/matches') {
                    // Serve one newest page however long the history is.
                    const limit = Number(url.searchParams.get('limit'));
                    return {
                        result: Array.from({ length: Math.min(count * 4, limit) }, (_, i) => ({
                            ...cpMatch(5000 - i, NOW, '1.00000000', '0.00010000'),
                            forward_asset: `PWTOKEN${i % count}`,
                        })),
                        result_count: count * 4,
                        next_cursor: count * 4 > limit ? 1 : null,
                    };
                }
                return null;
            });
            const rows = await markets.getMarkets('BTC');
            expect(rows).toHaveLength(count);
            expect(rows.every((row) => row.last_price === '0.0001')).toBe(true);
            return fetch.mock.calls.length;
        };

        const few = await readsFor(3);
        const many = await readsFor(900);
        expect(few).toBe(2);
        expect(many).toBe(few);
    });

    it('reads only open orders for an unscoped list (the dispenser browser seeds)', async () => {
        const { fetch, markets } = counterpartyMarkets((url) => (url.pathname === '/v2/orders'
            ? { result: [cpOrder(1, 'PWCPSVN', 'BTC')], result_count: 1, next_cursor: null }
            : null));

        const rows = await markets.getMarkets();

        expect(fetch.mock.calls.map(([input]) => new URL(String(input)).pathname)).toEqual(['/v2/orders']);
        expect(rows).toEqual([expect.objectContaining({ tick1: 'PWCPSVN', tick2: 'BTC', depth: 1 })]);
    });

    it('follows a Counterparty cursor past a short page', async () => {
        const { fetch, markets } = counterpartyMarkets((url) => {
            if (url.pathname !== '/v2/orders') return null;
            const page = Number(url.searchParams.get('cursor') || 0);
            return {
                result: Array.from({ length: 500 }, (_, i) => cpOrder(page * 500 + i + 1, 'PWCPSVN', 'BTC')),
                result_count: 1000,
                next_cursor: page === 0 ? 1 : null,
            };
        });

        const rows = await markets.getMarkets();

        expect(fetch).toHaveBeenCalledTimes(2);
        expect(rows).toEqual([expect.objectContaining({ name: 'PWCPSVN/BTC', depth: 1000 })]);
    });

    it('follows Counterparty order cursors and stops at the page cap', async () => {
        const { fetch, markets } = counterpartyMarkets((url) => {
            if (url.pathname !== '/v2/orders') return null;
            const page = Number(url.searchParams.get('cursor') || 0);
            return {
                result: Array.from({ length: 1000 }, (_, i) => cpOrder(page * 1000 + i + 1, 'PWCPSVN', 'BTC')),
                result_count: 99_000,
                next_cursor: page + 1,
            };
        });

        const rows = await markets.getMarkets();

        const orderReads = fetch.mock.calls
            .map(([input]) => new URL(String(input)))
            .filter((url) => url.pathname === '/v2/orders');
        expect(orderReads).toHaveLength(5);
        expect(orderReads.map((url) => url.searchParams.get('cursor'))).toEqual([null, '1', '2', '3', '4']);
        expect(rows).toEqual([expect.objectContaining({ name: 'PWCPSVN/BTC', depth: 5000 })]);
    });

    it('prices Dogeparty pairs with one bulk divisibility read and no per-asset reads', async () => {
        const { fetch, markets } = dogepartyMarkets({
            get_orders: (params) => {
                const give = filterValue(params, 'give_asset');
                const get = filterValue(params, 'get_asset');
                if (give === 'DOGE') return [{ tx_hash: HASH_A, give_asset: 'DOGE', get_asset: 'PWXDPSIX', give_remaining: 100_000_000, status: 'open' }];
                if (get === 'DOGE') {
                    return [
                        { tx_hash: HASH_B, give_asset: 'PWXDPCARD', get_asset: 'DOGE', give_remaining: 3, status: 'open' },
                        { tx_hash: 'cc'.repeat(32), give_asset: 'PWXDPSIX', get_asset: 'DOGE', give_remaining: 0, status: 'open' },
                    ];
                }
                return [];
            },
            get_order_matches: (params) => {
                const forward = filterValue(params, 'forward_asset');
                const backward = filterValue(params, 'backward_asset');
                if (forward === 'PWXDPCARD' || backward === 'DOGE') {
                    return [
                        // An indivisible card: 2 cards for 30 DOGE is 15 DOGE each.
                        { id: `${HASH_A}_${HASH_B}`, forward_asset: 'PWXDPCARD', forward_quantity: 2, backward_asset: 'DOGE', backward_quantity: 3_000_000_000, block_index: 190, tx1_index: 9, status: 'completed' },
                        { id: `${HASH_B}_${HASH_A}`, forward_asset: 'PWXDPCARD', forward_quantity: 1, backward_asset: 'DOGE', backward_quantity: 100_000_000, block_index: 120, tx1_index: 4, status: 'completed' },
                    ];
                }
                return [];
            },
            get_asset_info: (params) => params.assets
                .filter((asset) => asset === 'PWXDPCARD')
                .map((asset) => ({ asset, divisible: false })),
        });

        const rows = await markets.getMarkets('DOGE');

        const calls = fetch.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
        expect(calls.map((call) => call.method).sort()).toEqual([
            'get_asset_info',
            'get_order_matches',
            'get_order_matches',
            'get_orders',
            'get_orders',
        ]);
        expect(calls.find((call) => call.method === 'get_asset_info').params.assets).toEqual(['PWXDPCARD']);
        expect(rows.map(({ name, depth, last_price }) => [name, depth, last_price])).toEqual([
            ['PWXDPCARD/DOGE', 1, '15'],
            ['PWXDPSIX/DOGE', 1, undefined],
        ]);
        // Dogeparty match rows carry no time, so the list gives no 24h change.
        expect(rows[0].change_24h).toBeUndefined();
    });

    it('keeps the Dogeparty read count fixed as the chain and its trade history grow', async () => {
        const readsFor = async (count) => {
            const matchRequests = [];
            const { fetch, markets } = dogepartyMarkets({
                get_orders: (params) => (filterValue(params, 'get_asset') === 'XDP'
                    ? Array.from({ length: count }, (_, i) => ({
                        tx_hash: i.toString(16).padStart(64, '0'), give_asset: `PWXDP${i}`, get_asset: 'XDP', give_remaining: 5, status: 'open',
                    }))
                    : []),
                // Hold 2500 trades per side and serve only the newest page asked for.
                get_order_matches: (params) => {
                    matchRequests.push(params);
                    if (filterValue(params, 'backward_asset') !== 'XDP') return [];
                    return Array.from({ length: Math.min(2500, params.limit) }, (_, i) => ({
                        id: `${i}`, forward_asset: `PWXDP${i % count}`, forward_quantity: 5, backward_asset: 'XDP', backward_quantity: 100_000_000, block_index: 9000 - i, status: 'completed',
                    }));
                },
                get_asset_info: (params) => params.assets.map((asset) => ({ asset, divisible: false })),
            });
            const rows = await markets.getMarkets('XDP');
            expect(rows).toHaveLength(count);
            expect(rows.every((row) => row.last_price === '0.2')).toBe(true);
            expect(matchRequests.every((params) => params.order_by === 'block_index'
                && params.order_dir === 'DESC' && params.limit === 1000)).toBe(true);
            return fetch.mock.calls.length;
        };

        // Up to 250 priced assets share one get_asset_info request (see getAssetsInfo).
        const few = await readsFor(3);
        const many = await readsFor(240);
        expect(few).toBe(5);
        expect(many).toBe(few);
    });
});

describe('protocol reads for the Exchange list', () => {
    it('reads Counterparty matches for one asset from its asset route', async () => {
        const fetch = vi.fn(async () => Response.json({ result: [], result_count: 0 }));
        const client = new CounterpartyQueryClient({ servers: ['https://counterparty.example'], explorers: [], fetch });

        await client.getOrderMatches({ asset: 'PWCPSVN', status: 'completed', limit: 1000 });

        const url = new URL(String(fetch.mock.calls[0][0]));
        expect(url.pathname).toBe('/v2/assets/PWCPSVN/matches');
        expect(url.searchParams.get('status')).toBe('completed');
    });

    it('reads Dogeparty matches for one asset on either side, newest first', async () => {
        const fetch = vi.fn(async (_url, init) => {
            const request = JSON.parse(String(init.body));
            const forward = filterValue(request.params, 'forward_asset');
            const result = forward
                ? [{ id: 'f', forward_asset: forward, block_index: 120 }]
                : [{ id: 'b', backward_asset: filterValue(request.params, 'backward_asset'), block_index: 150 }];
            return Response.json({ jsonrpc: '2.0', id: request.id, result });
        });
        const client = new DogepartyQueryClient({
            nodeUrls: ['https://dogeparty.example/rpc/'], explorerUrls: [], nativeBalanceSources: [], fetch,
        });

        const rows = await client.getOrderMatches({ asset: 'PWXDPSIX', status: 'completed' });

        const filters = fetch.mock.calls.map(([, init]) => JSON.parse(String(init.body)).params.filters);
        expect(filters).toEqual([
            [{ field: 'forward_asset', op: '==', value: 'PWXDPSIX' }, { field: 'status', op: '==', value: 'completed' }],
            [{ field: 'backward_asset', op: '==', value: 'PWXDPSIX' }, { field: 'status', op: '==', value: 'completed' }],
        ]);
        expect(rows.map((row) => row.id)).toEqual(['b', 'f']);
    });

    it('reads only the newest Dogeparty matches in one request per side when bounded', async () => {
        const fetch = vi.fn(async (_url, init) => {
            const request = JSON.parse(String(init.body));
            const result = Array.from({ length: request.params.limit }, (_, i) => ({
                id: `${request.id}-${i}`, block_index: 500 - i,
            }));
            return Response.json({ jsonrpc: '2.0', id: request.id, result });
        });
        const client = new DogepartyQueryClient({
            nodeUrls: ['https://dogeparty.example/rpc/'], explorerUrls: [], nativeBalanceSources: [], fetch,
        });

        const rows = await client.getOrderMatches({ asset: 'PWXDPSIX', status: 'completed', latest: 3 });

        const params = fetch.mock.calls.map(([, init]) => JSON.parse(String(init.body)).params);
        expect(params).toEqual([
            {
                filters: [{ field: 'forward_asset', op: '==', value: 'PWXDPSIX' }, { field: 'status', op: '==', value: 'completed' }],
                order_by: 'block_index', order_dir: 'DESC', limit: 3,
            },
            {
                filters: [{ field: 'backward_asset', op: '==', value: 'PWXDPSIX' }, { field: 'status', op: '==', value: 'completed' }],
                order_by: 'block_index', order_dir: 'DESC', limit: 3,
            },
        ]);
        expect(rows).toHaveLength(3);
        expect(rows.map((row) => row.block_index)).toEqual([500, 500, 499]);
    });

    it('reads many Dogeparty assets in one get_asset_info call per 250', async () => {
        const fetch = vi.fn(async (_url, init) => {
            const request = JSON.parse(String(init.body));
            return Response.json({
                jsonrpc: '2.0',
                id: request.id,
                result: request.params.assets.map((asset) => ({ asset, divisible: true })),
            });
        });
        const client = new DogepartyQueryClient({
            nodeUrls: ['https://dogeparty.example/rpc/'], explorerUrls: [], nativeBalanceSources: [], fetch,
        });
        const assets = Array.from({ length: 260 }, (_, i) => `PWASSET${i}`);

        const rows = await client.getAssetsInfo({ assets: [...assets, 'PWASSET0', ' '] });

        expect(rows).toHaveLength(260);
        const batches = fetch.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
        expect(batches.map((call) => [call.method, call.params.assets.length])).toEqual([
            ['get_asset_info', 250],
            ['get_asset_info', 10],
        ]);
    });
});
