// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

import { createPartyMarketMethods } from '../../../../packages/party/src/sdk/markets.js';
import { CounterpartyQueryClient } from '../../../../packages/protocol-counterparty/src/query.ts';
import { DogepartyQueryClient } from '../../../../packages/protocol-dogeparty/src/query.ts';
import { dispenserLiveState } from '../../../../packages/core/src/flows/dispenserQueries.js';
import {
    dispenserFillPriceLabel,
    isOpenDispenserSelling,
} from '../../../../packages/core/src/shared/utils/dispenserPricing.js';
import {
    dispenserStockLeft,
    dispenserStockTotal,
} from '../../../../packages/core/src/shared/components/DispenserExplorerCard.jsx';
import { deriveStatus, fillStateOf, orderTerms } from '../../../../packages/core/src/shared/utils/orderView.js';

const BTC_CONFIG = Object.freeze({
    protocol: 'counterparty',
    nativeAsset: 'BTC',
    protocolAsset: 'XCP',
});
const DOGE_CONFIG = Object.freeze({
    protocol: 'dogeparty',
    networkKind: 'regtest',
    nativeAsset: 'DOGE',
    protocolAsset: 'XDP',
});
const OWNER = 'bcrt1qpartywalletmarketowner';
const DOGE_OWNER = 'nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi';
const CORE_DOGE_OWNER = 'mjhmwsnGRjnu3kyantFW4gzJbRWwYQAug4';
const DOGE_PAYEE = 'neVatF3PnJ55aKqNEaHK64CyE4S2m6hpaZ';
const ORDER_HASH = 'ab'.repeat(32);
const DISPENSER_HASH = 'cd'.repeat(32);
const MATCH_ID = `${'12'.repeat(32)}_${'34'.repeat(32)}`;

function counterpartyOrder(overrides = {}) {
    return {
        tx_index: 77,
        tx_hash: ORDER_HASH,
        block_index: 900,
        block_time: 1_800_000_000,
        source: OWNER,
        give_asset: 'XCP',
        give_quantity: 500_000_000,
        give_quantity_normalized: '5.00000000',
        give_remaining: 500_000_000,
        give_remaining_normalized: '5.00000000',
        get_asset: 'BTC',
        get_quantity: 10_000,
        get_quantity_normalized: '0.00010000',
        get_remaining: 10_000,
        get_remaining_normalized: '0.00010000',
        status: 'open',
        ...overrides,
    };
}

function counterpartyDispenser(overrides = {}) {
    return {
        tx_index: 81,
        tx_hash: DISPENSER_HASH,
        block_index: 901,
        block_time: 1_800_000_100,
        source: OWNER,
        asset: 'RAREPEPE',
        asset_info: { divisible: true },
        give_quantity: 100_000_000,
        give_quantity_normalized: '1.00000000',
        escrow_quantity: 1_000_000_000,
        escrow_quantity_normalized: '10.00000000',
        give_remaining: 700_000_000,
        give_remaining_normalized: '7.00000000',
        satoshirate: 25_000,
        satoshirate_normalized: '0.00025000',
        status: 0,
        ...overrides,
    };
}

describe('PartyWallet market adapter', () => {
    it.each([
        ['Counterparty', BTC_CONFIG, OWNER, OWNER, { result: [] }],
        ['Dogeparty', DOGE_CONFIG, CORE_DOGE_OWNER, DOGE_OWNER, []],
    ])('lists a pending %s native-coin match for its payer with the protocol id', async (
        _protocol, config, walletPayer, protocolPayer, emptyResponse,
    ) => {
        const raw = {
            id: MATCH_ID,
            action_index: 91,
            tx0_hash: '12'.repeat(32),
            tx1_hash: '34'.repeat(32),
            tx0_address: protocolPayer,
            tx1_address: config.protocol === 'dogeparty' ? DOGE_PAYEE : 'payer-destination',
            forward_asset: config.nativeAsset,
            forward_quantity: 50_000_000,
            forward_quantity_normalized: '0.50000000',
            backward_asset: 'PWFIXTURE',
            backward_quantity: 2,
            backward_quantity_normalized: '2',
            status: 'pending',
            match_expire_index: 1_234,
        };
        const response = Array.isArray(emptyResponse) ? [raw] : { result: [raw], result_count: 1 };
        const query = {
            getOrderMatches: vi.fn(async () => response),
            getNetworkInfo: vi.fn(async () => ({ block_height: 1_200 })),
        };
        const markets = createPartyMarketMethods(query, config);

        const obligations = await markets.getCoinpayObligations(walletPayer, 'address');

        expect(query.getOrderMatches).toHaveBeenCalledWith(expect.objectContaining({
            address: walletPayer,
            status: 'pending',
        }));
        expect(obligations.data).toHaveLength(1);
        expect(obligations.data[0]).toEqual(expect.objectContaining({
            action_index: MATCH_ID,
            order_match_action_index: '91',
            order_match_id: MATCH_ID,
            payer_address: walletPayer,
            coin_amount: '0.50000000',
            coinpay_status: 'pending_coinpay',
            status: 'pending_coinpay',
            give_tick: '',
            give_amount: '0.50000000',
            get_tick: 'PWFIXTURE',
            get_amount: '2',
            expiration: {
                kind: 'party-block',
                height: 1_234,
                tipHeight: 1_200,
                blockSeconds: config.protocol === 'dogeparty' ? 60 : 600,
            },
        }));
        await expect(markets.getAction(MATCH_ID)).resolves.toMatchObject({
            order_match_id: MATCH_ID,
        });
    });

    it('returns address-keyed pending obligations for the coinpay batch flow', async () => {
        const payers = ['bc1qbatchpayerone', 'bc1qbatchpayertwo'];
        const query = {
            getOrderMatches: vi.fn(async ({ address }) => ({
                result: [{
                    id: address === payers[0] ? MATCH_ID : `${'56'.repeat(32)}_${'78'.repeat(32)}`,
                    tx0_address: address,
                    tx1_address: 'bc1qbatchpayee',
                    forward_asset: 'BTC',
                    forward_quantity_normalized: '0.25',
                    backward_asset: 'PWFIXTURE',
                    backward_quantity_normalized: '1',
                    status: 'pending',
                }],
                result_count: 1,
            })),
        };
        const markets = createPartyMarketMethods(query, BTC_CONFIG);

        const batch = await markets.getCoinpayObligationsBatch([
            payers[0], payers[1], payers[0],
        ]);

        expect(query.getOrderMatches).toHaveBeenCalledTimes(2);
        expect(Object.keys(batch)).toEqual(payers);
        expect(batch[payers[0]].coinpay_obligations.data[0]).toMatchObject({
            action_index: MATCH_ID,
            payer_address: payers[0],
            payee_address: 'bc1qbatchpayee',
            coin_amount: '0.25',
            coinpay_status: 'pending_coinpay',
        });
        expect(batch[payers[1]].coinpay_obligations.data).toHaveLength(1);
    });

    it('maps Counterparty address orders into upstream order rows and detail state', async () => {
        const query = {
            getOrders: vi.fn(async () => ({ result: [counterpartyOrder()], result_count: 1 })),
            getOrder: vi.fn(async () => ({
                result: counterpartyOrder({ status: 'cancelled', give_remaining_normalized: '0' }),
            })),
        };
        const markets = createPartyMarketMethods(query, BTC_CONFIG);

        const response = await markets.getOrders(OWNER, 'address');
        const row = response.data[0];

        expect(query.getOrders).toHaveBeenCalledWith(expect.objectContaining({
            address: OWNER,
            limit: 100,
            offset: 0,
            verbose: true,
        }));
        expect(row).toEqual(expect.objectContaining({
            action_index: '77',
            give_tick: 'XCP',
            get_tick: '',
            get_coin: 'BTC',
            give_amount: '5.00000000',
            get_amount: '0.00010000',
            status: 'valid',
            current_status: 'open',
        }));
        expect(orderTerms(row, 'BTC')).toEqual(expect.objectContaining({
            side: 'sell',
            main: '5 XCP',
            counter: '0.0001 BTC',
        }));
        await expect(markets.getOrderCancels(OWNER, 'address')).resolves.toEqual({
            data: [], total: 0, page: 1, limit: 100,
        });

        const detail = await markets.getAction('77');
        expect(query.getOrder).toHaveBeenCalledWith({ hash: ORDER_HASH, verbose: true });
        expect(fillStateOf(detail)).toEqual(expect.objectContaining({
            status: 'cancelled',
            giveRemaining: '0',
        }));
    });

    it('bypasses cached Counterparty rows on each bulk address-order refresh', async () => {
        let block = 217;
        const cached = new Map();
        const freshRows = () => block === 217
            ? [counterpartyOrder()]
            : [
                counterpartyOrder({
                    status: 'filled',
                    give_remaining: 0,
                    give_remaining_normalized: '0',
                    get_remaining: 0,
                    get_remaining_normalized: '0',
                }),
                counterpartyOrder({
                    tx_index: 78,
                    tx_hash: 'ef'.repeat(32),
                    block_index: 218,
                }),
            ];
        const fetch = vi.fn(async (input, init = {}) => {
            const url = String(input);
            if (url.includes('/order_matches')) {
                return new Response(JSON.stringify({ result: [], result_count: 0 }), {
                    headers: { 'content-type': 'application/json' },
                });
            }
            const body = JSON.stringify({ result: freshRows(), result_count: freshRows().length });
            if (init.cache !== 'no-store' && cached.has(url)) return cached.get(url).clone();
            const response = new Response(body, { headers: { 'content-type': 'application/json' } });
            if (init.cache !== 'no-store') cached.set(url, response.clone());
            return response;
        });
        const query = new CounterpartyQueryClient({
            servers: ['https://counterparty.test'],
            explorers: [],
            fetch,
        });
        const markets = createPartyMarketMethods(query, BTC_CONFIG);

        const before = await markets.getOrders(OWNER, 'address');
        block = 218;
        const after = await markets.getOrders(OWNER, 'address');

        expect(before.data).toHaveLength(1);
        expect(before.data[0].current_status).toBe('open');
        expect(after.data).toHaveLength(2);
        expect(after.data[0].current_status).toBe('filled');
        expect(after.data[1].action_index).toBe('78');
        const orderReads = fetch.mock.calls.filter(([input]) => String(input).includes(`/v2/addresses/${OWNER}/orders`));
        expect(orderReads).toHaveLength(2);
        expect(orderReads.every(([, init]) => init.cache === 'no-store')).toBe(true);
        expect(fetch.mock.calls.some(([input]) => /\/v2\/orders\/[0-9a-f]{64}/.test(String(input)))).toBe(false);
    });

    it.each([
        ['Counterparty', BTC_CONFIG],
        ['Dogeparty', DOGE_CONFIG],
    ])('keeps a fully matched %s order detail open while payment is pending', async (_name, config) => {
        const pending = {
            tx0_hash: ORDER_HASH,
            tx1_hash: '34'.repeat(32),
            status: 'pending',
        };
        const query = {
            getOrder: vi.fn(async () => counterpartyOrder({
                status: 'filled',
                give_remaining_normalized: '0',
                get_remaining_normalized: '0',
            })),
            getOrderMatches: vi.fn(async () => ({ result: [pending], result_count: 1 })),
        };
        const markets = createPartyMarketMethods(query, config);

        const detail = await markets.getAction(ORDER_HASH);

        expect(query.getOrderMatches).toHaveBeenCalledTimes(1);
        expect(query.getOrderMatches).toHaveBeenCalledWith({
            orderHash: ORDER_HASH,
            status: 'pending',
            limit: 100,
            offset: 0,
            verbose: true,
        });
        expect(detail).toMatchObject({
            current_status: 'open',
            coinpay_status: 'pending_coinpay',
            give_remaining: null,
            get_remaining: null,
            state: { status: 'open', give_remaining: null },
        });
    });

    it('queries both sides of an asset pair and excludes closed orders from the book', async () => {
        const closed = counterpartyOrder({
            tx_index: 78,
            tx_hash: 'ef'.repeat(32),
            give_asset: 'BTC',
            give_quantity_normalized: '0.00020000',
            give_remaining_normalized: '0',
            get_asset: 'XCP',
            get_quantity_normalized: '8.00000000',
            get_remaining_normalized: '0',
        });
        const query = {
            getOrders: vi.fn(async () => ({ result: [counterpartyOrder(), closed], result_count: 2 })),
        };
        const markets = createPartyMarketMethods(query, BTC_CONFIG);

        const response = await markets.getMarketOrders('XCP', 'BTC');
        const book = await markets.getOrderbook('XCP', 'BTC');

        expect(query.getOrders).toHaveBeenCalledWith(expect.objectContaining({
            asset1: 'XCP',
            asset2: 'BTC',
            status: 'open',
        }));
        expect(response.data).toHaveLength(1);
        expect(book.asks).toEqual([['0.00002', '5.00000000']]);
        expect(book.bids).toEqual([]);
    });

    it('maps pair matches and keeps divisible and indivisible price math exact', async () => {
        const query = {
            getOrders: vi.fn(async () => ({ result: [
                counterpartyOrder({
                    give_asset: 'CARD',
                    give_asset_info: { divisible: false },
                    give_quantity: 2,
                    give_quantity_normalized: undefined,
                    give_remaining: 2,
                    give_remaining_normalized: undefined,
                    get_asset: 'XCP',
                    get_asset_info: { divisible: true },
                    get_quantity: 300_000_000,
                    get_quantity_normalized: undefined,
                    get_remaining: 300_000_000,
                    get_remaining_normalized: undefined,
                }),
                counterpartyOrder({
                    tx_index: 79,
                    tx_hash: '98'.repeat(32),
                    give_asset: 'XCP',
                    give_asset_info: { divisible: true },
                    give_quantity: 100_000_000,
                    give_quantity_normalized: undefined,
                    give_remaining: 100_000_000,
                    give_remaining_normalized: undefined,
                    get_asset: 'CARD',
                    get_asset_info: { divisible: false },
                    get_quantity: 4,
                    get_quantity_normalized: undefined,
                    get_remaining: 4,
                    get_remaining_normalized: undefined,
                }),
            ], result_count: 2 })),
            getOrderMatches: vi.fn(async () => ({ result: [{
                id: MATCH_ID,
                tx0_hash: '12'.repeat(32),
                tx1_hash: '34'.repeat(32),
                forward_asset: 'CARD',
                forward_asset_info: { divisible: false },
                forward_quantity: 2,
                backward_asset: 'XCP',
                backward_asset_info: { divisible: true },
                backward_quantity: 300_000_000,
                block_time: 1_800_000_200,
                status: 'completed',
            }], result_count: 1 })),
        };
        const markets = createPartyMarketMethods(query, BTC_CONFIG);

        await expect(markets.getOrderbook('CARD', 'XCP')).resolves.toEqual({
            asks: [['1.5', '2']],
            bids: [['0.25', '4']],
        });
        const history = await markets.getMarketHistory('CARD', 'XCP');

        expect(query.getOrderMatches).toHaveBeenCalledWith(expect.objectContaining({
            asset1: 'CARD',
            asset2: 'XCP',
            status: 'completed',
            limit: 100,
            offset: 0,
            verbose: true,
        }));
        expect(history.data).toEqual([expect.objectContaining({
            action_index: MATCH_ID,
            give_tick: 'CARD',
            get_tick: 'XCP',
            give_amount: '2',
            get_amount: '3',
            price: '1.5',
            amount: '2',
            type: 'buy',
            timestamp: 1_800_000_200,
        })]);
    });

    it('fills Dogeparty history times with one cached bulk block read', async () => {
        const matches = [
            { block_index: 177, forward_quantity_normalized: '10', backward_quantity_normalized: '10' },
            { block_index: 177, forward_quantity_normalized: '5', backward_quantity_normalized: '5' },
            { block_index: 178, forward_quantity_normalized: '2', backward_quantity_normalized: '4' },
        ].map((row, index) => ({
            id: `${String(index + 1).padStart(2, '0').repeat(32)}_${String(index + 4).padStart(2, '0').repeat(32)}`,
            tx0_hash: String(index + 1).padStart(2, '0').repeat(32),
            tx1_hash: String(index + 4).padStart(2, '0').repeat(32),
            forward_asset: 'PWXDPSVN',
            backward_asset: 'DOGE',
            status: 'completed',
            ...row,
        }));
        const query = {
            getOrderMatches: vi.fn(async () => matches),
            getBlocks: vi.fn(async () => [
                { block_index: 177, block_time: 1_800_000_177 },
                { block_index: 178, block_time: 1_800_000_178 },
            ]),
            getAssetInfo: vi.fn(async () => ({ divisible: true })),
        };
        const markets = createPartyMarketMethods(query, DOGE_CONFIG);

        const first = await markets.getMarketHistory('PWXDPSVN', 'DOGE');
        const second = await markets.getMarketHistory('PWXDPSVN', 'DOGE');

        expect(query.getBlocks).toHaveBeenCalledTimes(1);
        expect(query.getBlocks).toHaveBeenCalledWith({ blockIndexes: [177, 178] });
        expect(first.data.map((row) => row.timestamp)).toEqual([
            1_800_000_177, 1_800_000_177, 1_800_000_178,
        ]);
        expect(second.data).toHaveLength(3);
    });

    it('projects trade and owned-order sides from the shown pair orientation', async () => {
        const buyMatch = {
            id: MATCH_ID,
            tx0_hash: '12'.repeat(32),
            tx1_hash: '34'.repeat(32),
            forward_asset: 'CARD',
            forward_quantity_normalized: '2',
            backward_asset: 'XCP',
            backward_quantity_normalized: '3',
            block_time: 1_800_000_200,
            status: 'completed',
        };
        const query = {
            getOrders: vi.fn(async () => ({ result: [
                counterpartyOrder({
                    give_asset: 'XCP',
                    give_quantity_normalized: '3',
                    give_remaining_normalized: '3',
                    get_asset: 'CARD',
                    get_quantity_normalized: '2',
                    get_remaining_normalized: '2',
                }),
            ], result_count: 1 })),
            getOrderMatches: vi.fn(async () => ({ result: [buyMatch], result_count: 1 })),
        };
        const markets = createPartyMarketMethods(query, BTC_CONFIG);

        await expect(markets.getMarketHistory('CARD', 'XCP')).resolves.toMatchObject({
            data: [{ type: 'buy', price: '1.5', amount: '2' }],
        });
        await expect(markets.getMarketHistory('XCP', 'CARD')).resolves.toMatchObject({
            data: [{ type: 'sell', price: '0.666666666666666666', amount: '3' }],
        });
        await expect(markets.getMarketOrders('CARD', 'XCP')).resolves.toMatchObject({
            data: [{ type: 'buy', price: '1.5', amount: '2' }],
        });
    });

    it('keeps a fully matched order open while its coin payment is pending', async () => {
        const pending = {
            tx0_hash: ORDER_HASH,
            tx1_hash: '34'.repeat(32),
            status: 'pending',
        };
        const query = {
            getOrders: vi.fn(async () => ({ result: [counterpartyOrder({
                status: 'filled',
                expire_index: 1_234,
                give_remaining: 0,
                give_remaining_normalized: '0',
                get_remaining: 0,
                get_remaining_normalized: '0',
            })], result_count: 1 })),
            getOrderMatches: vi.fn(async () => ({ result: [pending], result_count: 1 })),
        };
        const markets = createPartyMarketMethods(query, BTC_CONFIG);

        const response = await markets.getMarketOrders('XCP', 'BTC', OWNER);

        expect(query.getOrders).toHaveBeenCalledWith(expect.not.objectContaining({ status: 'open' }));
        expect(query.getOrderMatches).toHaveBeenCalledWith(expect.objectContaining({
            address: OWNER,
            status: 'pending',
        }));
        expect(response.data).toEqual([expect.objectContaining({
            current_status: 'open',
            coinpay_status: 'pending_coinpay',
            give_remaining: null,
            get_remaining: null,
            type: 'sell',
            expiration: null,
            state: expect.objectContaining({ expiration: null }),
        })]);
        const row = response.data[0];
        expect(deriveStatus({ key: 'pending-order', row, fill: fillStateOf(row) }, new Set(), 1_800_000_000))
            .toBe('open');
    });

    it('returns an empty history instead of refusing a protocol without pair matches', async () => {
        const markets = createPartyMarketMethods({
            getOrders: vi.fn(async () => ({ result: [], result_count: 0 })),
        }, BTC_CONFIG);

        await expect(markets.getMarketHistory('CARD', 'XCP')).resolves.toEqual({
            data: [], total: 0, page: 1, limit: 100,
        });
    });

    it('maps open and closed dispensers through upstream pricing and stock builders', async () => {
        const query = {
            getDispensers: vi.fn(async () => ({ result: [counterpartyDispenser()], result_count: 1 })),
            getDispenser: vi.fn(async () => ({ result: counterpartyDispenser({ status: 10, give_remaining: 0 }) })),
        };
        const markets = createPartyMarketMethods(query, BTC_CONFIG);

        const response = await markets.getDispensers('RAREPEPE', 'token');
        const row = response.data[0];

        expect(query.getDispensers).toHaveBeenCalledWith(expect.objectContaining({ asset: 'RAREPEPE' }));
        expect(row).toEqual(expect.objectContaining({
            action_index: '81',
            give_tick: 'RAREPEPE',
            give_amount: '1.00000000',
            give_escrow: '10.00000000',
            escrow_remaining: '7.00000000',
            get_coin: 'BTC',
            get_amount: '0.00025000',
            status: 'valid',
            current_status: 'open',
        }));
        expect(dispenserFillPriceLabel(row)).toBe('0.00025000 BTC');
        expect(dispenserStockLeft(row)).toBe(7);
        expect(dispenserStockTotal(row)).toBe(10);
        expect(isOpenDispenserSelling(row, 'RAREPEPE')).toBe(true);

        const detail = await markets.getAction('81');
        expect(query.getDispenser).toHaveBeenCalledWith({ hash: DISPENSER_HASH, verbose: true });
        expect(dispenserLiveState(detail.dispenser).status).toBe('closed');
        expect(isOpenDispenserSelling(detail.dispenser, 'RAREPEPE')).toBe(false);
    });

    it('normalizes recorded Dogeparty node rows before upstream builders read them', async () => {
        const ordersFixture = JSON.parse(readFileSync('test/fixtures/dogeparty/get-orders.json', 'utf8'));
        const dispensersFixture = JSON.parse(readFileSync('test/fixtures/dogeparty/get-dispensers.json', 'utf8'));
        const query = {
            getOrders: vi.fn(async () => [{
                ...ordersFixture.response.result[0],
                get_address: DOGE_OWNER,
            }]),
            getDispensers: vi.fn(async () => [{
                ...dispensersFixture.response.result[1],
                open_address: DOGE_OWNER,
                oracle_address: DOGE_OWNER,
            }]),
            getAssetInfo: vi.fn(async ({ asset }) => ({ asset, divisible: true })),
        };
        const markets = createPartyMarketMethods(query, DOGE_CONFIG);

        const orders = await markets.getOrders(CORE_DOGE_OWNER, 'address');
        const dispensers = await markets.getDispensers(CORE_DOGE_OWNER, 'source');

        expect(orders.data[0].source).toBe(CORE_DOGE_OWNER);
        expect(orders.data[0].get_address).toBe(CORE_DOGE_OWNER);
        expect(dispensers.data[0].source).toBe(CORE_DOGE_OWNER);
        expect(dispensers.data[0].open_address).toBe(CORE_DOGE_OWNER);
        expect(dispensers.data[0].oracle_address).toBe(CORE_DOGE_OWNER);
        expect(dispensers.data[0].address).toBe(CORE_DOGE_OWNER);

        expect(orderTerms(orders.data[0], 'DOGE')).toEqual(expect.objectContaining({
            main: '1 XDP',
            counter: '1 PWFIXTURE',
        }));
        expect(dispensers.data[0]).toEqual(expect.objectContaining({
            give_tick: 'PWFIXTURE',
            give_amount: '1',
            give_escrow: '10',
            escrow_remaining: '10',
            get_amount: '1',
            get_coin: 'DOGE',
            current_status: 'open',
        }));
        expect(dispenserFillPriceLabel(dispensers.data[0])).toBe('1 DOGE');
    });
});

describe('protocol order and dispenser detail endpoints', () => {
    it('uses Counterparty v2 pair routes for open orders and matches', async () => {
        const fetch = vi.fn(async () => Response.json({ result: [], result_count: 0 }));
        const client = new CounterpartyQueryClient({
            servers: ['https://counterparty.example'],
            explorers: [],
            fetch,
        });

        await client.getOrders({ asset1: 'CARD', asset2: 'XCP', status: 'open' });
        await client.getOrderMatches({ asset1: 'CARD', asset2: 'XCP', status: 'completed' });

        const urls = fetch.mock.calls.map(([input]) => new URL(String(input)));
        expect(urls.map((url) => url.pathname)).toEqual([
            '/v2/orders/CARD/XCP',
            '/v2/orders/CARD/XCP/matches',
        ]);
        expect(urls[0].searchParams.get('status')).toBe('open');
        expect(urls[1].searchParams.get('status')).toBe('completed');
    });

    it('uses the Counterparty v2 order hash route', async () => {
        const fetch = vi.fn(async () => Response.json({ result: counterpartyOrder() }));
        const client = new CounterpartyQueryClient({
            servers: ['https://counterparty.example'],
            explorers: [],
            fetch,
        });

        await client.getOrder({ hash: ORDER_HASH });

        expect(fetch).toHaveBeenCalledTimes(1);
        expect(new URL(fetch.mock.calls[0][0]).pathname).toBe(`/v2/orders/${ORDER_HASH}`);
        expect(new URL(fetch.mock.calls[0][0]).search).toBe('?verbose=true');
    });

    it('reads an address\'s Counterparty matches from the global pending list (v2 has no address route)', async () => {
        const fetch = vi.fn(async (input) => {
            const url = new URL(String(input));
            if (!url.searchParams.get('cursor')) {
                return Response.json({ result: [{ id: 'a', tx0_address: OWNER, tx1_address: 'x' }, { id: 'b', tx0_address: 'y', tx1_address: 'z' }], next_cursor: 7 });
            }
            return Response.json({ result: [{ id: 'c', tx0_address: 'y', tx1_address: OWNER }], next_cursor: null });
        });
        const client = new CounterpartyQueryClient({
            servers: ['https://counterparty.example'],
            explorers: [],
            fetch,
        });

        const response = await client.getOrderMatches({ address: OWNER, status: 'pending' });

        const urls = fetch.mock.calls.map(([input]) => new URL(String(input)));
        expect(urls.map((url) => url.pathname)).toEqual(['/v2/order_matches', '/v2/order_matches']);
        expect(urls.every((url) => url.searchParams.get('status') === 'pending')).toBe(true);
        expect(urls[1].searchParams.get('cursor')).toBe('7');
        expect(response.result.map((row) => row.id)).toEqual(['a', 'c']);
    });

    it('uses Dogeparty RPC filters for pairs, assets, and hash details', async () => {
        const fetch = vi.fn(async (_url, init) => {
            const request = JSON.parse(String(init.body));
            const filters = request.params.filters;
            const filterList = Array.isArray(filters) ? filters : [filters];
            const hash = filterList.find((filter) => filter?.field === 'tx_hash')?.value;
            return Response.json({
                jsonrpc: '2.0',
                id: request.id,
                result: hash ? [{ ...counterpartyOrder(), tx_hash: hash }] : [],
            });
        });
        const client = new DogepartyQueryClient({
            nodeUrls: ['https://dogeparty.example/rpc/'],
            explorerUrls: [],
            nativeBalanceSources: [],
            fetch,
        });

        await client.getOrders({ asset1: 'XDP', asset2: 'PWFIXTURE', status: 'open' });
        await client.getOrderMatches({ asset1: 'XDP', asset2: 'PWFIXTURE', status: 'completed' });
        await client.getOrders({ asset: 'PWFIXTURE' });
        await client.getOrder({ hash: ORDER_HASH });
        await client.getDispensers({ asset: 'PWFIXTURE' });
        await client.getDispenser({ hash: DISPENSER_HASH });

        const calls = fetch.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
        const pairOrderFilters = calls
            .filter((call) => call.method === 'get_orders')
            .slice(0, 2)
            .map((call) => call.params.filters);
        expect(pairOrderFilters).toEqual([
            [
                { field: 'give_asset', op: '==', value: 'XDP' },
                { field: 'get_asset', op: '==', value: 'PWFIXTURE' },
                { field: 'status', op: '==', value: 'open' },
            ],
            [
                { field: 'give_asset', op: '==', value: 'PWFIXTURE' },
                { field: 'get_asset', op: '==', value: 'XDP' },
                { field: 'status', op: '==', value: 'open' },
            ],
        ]);
        const pairMatchFilters = calls
            .filter((call) => call.method === 'get_order_matches')
            .map((call) => call.params.filters);
        expect(pairMatchFilters).toEqual([
            [
                { field: 'forward_asset', op: '==', value: 'XDP' },
                { field: 'backward_asset', op: '==', value: 'PWFIXTURE' },
                { field: 'status', op: '==', value: 'completed' },
            ],
            [
                { field: 'forward_asset', op: '==', value: 'PWFIXTURE' },
                { field: 'backward_asset', op: '==', value: 'XDP' },
                { field: 'status', op: '==', value: 'completed' },
            ],
        ]);
        const filters = calls.map((call) => call.params.filters);
        expect(filters).toContainEqual({ field: 'tx_hash', op: '==', value: ORDER_HASH });
        expect(filters).toContainEqual({ field: 'asset', op: '==', value: 'PWFIXTURE' });
        expect(filters).toContainEqual({ field: 'tx_hash', op: '==', value: DISPENSER_HASH });
    });

    it('uses one Dogeparty get_blocks RPC for a page of block indexes', async () => {
        const fetch = vi.fn(async (_url, init) => {
            const request = JSON.parse(String(init.body));
            return Response.json({
                jsonrpc: '2.0',
                id: request.id,
                result: request.params.block_indexes.map((block_index) => ({ block_index })),
            });
        });
        const client = new DogepartyQueryClient({
            nodeUrls: ['https://dogeparty.example/rpc/'],
            explorerUrls: [],
            nativeBalanceSources: [],
            fetch,
        });

        await expect(client.getBlocks({ blockIndexes: [177, 178, 177] })).resolves.toEqual([
            { block_index: 177 },
            { block_index: 178 },
        ]);

        expect(fetch).toHaveBeenCalledTimes(1);
        expect(JSON.parse(String(fetch.mock.calls[0][1].body))).toMatchObject({
            method: 'get_blocks',
            params: { block_indexes: [177, 178] },
        });
    });

    it('sorts Dogeparty pair matches newest first by block and match transaction', async () => {
        const oldest = { id: 'oldest', block_index: 180, tx0_index: 8, tx1_index: 9 };
        const newest = { id: 'newest', block_index: 182, tx0_index: 12, tx1_index: 13 };
        const middleLater = { id: 'middle-later', block_index: 181, tx0_index: 10, tx1_index: 12 };
        const middleEarlier = { id: 'middle-earlier', block_index: 181, tx0_index: 9, tx1_index: 11 };
        let matchRead = 0;
        const fetch = vi.fn(async (_url, init) => {
            const request = JSON.parse(String(init.body));
            const result = request.method === 'get_order_matches'
                ? (matchRead++ === 0 ? [oldest, middleEarlier] : [newest, middleLater])
                : [];
            return Response.json({ jsonrpc: '2.0', id: request.id, result });
        });
        const client = new DogepartyQueryClient({
            nodeUrls: ['https://dogeparty.example/rpc/'],
            explorerUrls: [],
            nativeBalanceSources: [],
            fetch,
        });

        const matches = await client.getOrderMatches({
            asset1: 'PWXDPSVN',
            asset2: 'XDP',
            status: 'completed',
        });

        expect(matches.map((row) => row.id)).toEqual([
            'newest', 'middle-later', 'middle-earlier', 'oldest',
        ]);
    });

    it('converts Core regtest owner filters to Dogeparty aliases', async () => {
        const fetch = vi.fn(async (_url, init) => {
            const request = JSON.parse(String(init.body));
            return Response.json({ jsonrpc: '2.0', id: request.id, result: [] });
        });
        const client = new DogepartyQueryClient({
            network: 'testnet',
            nodeUrls: ['https://dogeparty.example/rpc/'],
            explorerUrls: [],
            nativeBalanceSources: [],
            fetch,
        });

        await client.getOrders({ address: CORE_DOGE_OWNER });
        await client.getDispensers({ address: CORE_DOGE_OWNER, asset: 'PWFIXTURE' });
        await client.getOrderMatches({ address: CORE_DOGE_OWNER, status: 'pending' });

        const filters = fetch.mock.calls.map(([, init]) => JSON.parse(String(init.body)).params.filters);
        expect(filters).toEqual([
            { field: 'source', op: '==', value: DOGE_OWNER },
            [
                { field: 'source', op: '==', value: DOGE_OWNER },
                { field: 'asset', op: '==', value: 'PWFIXTURE' },
            ],
            [
                { field: 'tx0_address', op: '==', value: DOGE_OWNER },
                { field: 'status', op: '==', value: 'pending' },
            ],
            [
                { field: 'tx1_address', op: '==', value: DOGE_OWNER },
                { field: 'status', op: '==', value: 'pending' },
            ],
        ]);
    });
});
