// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { walletBalances } from '../../../../packages/core/src/flows/balances.js';
import { listOwnedTokens } from '../../../../packages/core/src/flows/listOwnedTokens.js';
import { explorerReadFresh } from '../../../../packages/core/src/sdk/explorerRateLimit.js';
import { normalizeTokenInfo } from '../../../../packages/core/src/flows/tokenInfo.js';
import { resettableOwnedTokens } from '../../../../packages/party/src/forms/ResetSupplyForm.jsx';
import {
    createPartySdkFactory,
    PartyUnsupportedError,
} from '../../../../packages/party/src/sdk/createPartySdkFactory.js';
import { partyServerSettings } from '../../../../packages/party/src/sdk/serverSettings.js';
import { PARTY_CONNECT_SOURCES } from '../../../../packages/party/src/sdk/connectSources.js';
import { directivesFor } from '../../../../packages/web/src/csp.js';

const counterpartyBalances = JSON.parse(readFileSync(
    'test/fixtures/counterparty/query/balances.json',
    'utf8',
));
const counterpartyUtxos = JSON.parse(readFileSync(
    'test/fixtures/counterparty/query/utxos.json',
    'utf8',
));
const dogepartyReplay = JSON.parse(readFileSync(
    'test/fixtures/dogeparty/query/replay.json',
    'utf8',
));

class LocalXChainSDK {
    constructor(options) {
        this.options = options;
        this.wallet = {
            deriveAddress: vi.fn(() => 'local-address'),
            importWIF: vi.fn((wif) => ({ wif, publicKeyHex: '02fixture', compressed: true })),
            signPsbt: vi.fn(() => ({ txHex: '00', txid: '11', psbtHex: '22' })),
            decomposePsbt: vi.fn(() => ({ inputs: [], outputs: [] })),
            txidOf: vi.fn(() => 'local-txid'),
            validateAddress: vi.fn(() => ({ valid: true, type: 'p2pkh', network: options.network, error: null })),
            getBitcoinNetwork: vi.fn(() => ({ name: options.network, dustThreshold: 546 })),
            broadcastTx: vi.fn(() => Promise.reject(new Error('must not run'))),
        };
        this.auth = {
            signMessage: vi.fn(() => 'signature'),
            verifyMessage: vi.fn(() => ({ valid: true, error: null })),
            generateChallenge: vi.fn(() => 'challenge'),
        };
    }
}

function response(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

function memoryCollection(records) {
    return {
        get: async (id) => records.find((record) => record.id === id) ?? null,
        list: async () => records,
        findBy: async (field, value) => records.filter((record) => record[field] === value),
    };
}

function walletContext(chainId, address) {
    const [coin, network] = chainId.split('-');
    const descriptor = { id: chainId, coin, networkKind: network };
    const vault = {
        wallets: memoryCollection([{ id: 'wallet-1', importedKeys: [] }]),
        accounts: memoryCollection([{ id: 'account-1', walletId: 'wallet-1' }]),
        addresses: memoryCollection([{
            id: 'address-1',
            accountId: 'account-1',
            chain: coin,
            network,
            addressType: 'p2pkh',
            derivationPath: 'm/0/0',
            label: 'Fixture',
            address,
        }]),
        pendingTxs: memoryCollection([]),
    };
    const chainRegistry = {
        chainIdFor: (candidateCoin, candidateNetwork) => (
            candidateCoin === coin && candidateNetwork === network ? chainId : null
        ),
        descriptorFor: (candidate) => (candidate === chainId ? descriptor : null),
    };
    return { vault, chainRegistry };
}

async function aggregate(sdk, chainId, address) {
    const { vault, chainRegistry } = walletContext(chainId, address);
    const result = await walletBalances({
        vault,
        walletId: 'wallet-1',
        chainRegistry,
        sdkRegistry: { get: () => sdk },
    });
    return result[chainId][0].balances;
}

function dogepartyFetch(requested) {
    return vi.fn(async (input, init) => {
        const url = new URL(typeof input === 'string' ? input : input.url);
        const method = init?.method ?? 'GET';
        requested.push(url.href);
        if (url.hostname === 'api.blockcypher.com') return response({ error: 'fixture miss' }, 503);
        const exchange = dogepartyReplay.exchanges.find((candidate) => (
            candidate.method === method
            && candidate.path === url.pathname
            && candidate.response !== undefined
        ));
        return exchange ? response(exchange.response) : response({ error: 'fixture miss' }, 404);
    });
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('createPartySdkFactory balance source', () => {
    it('reads plain BTC status without requesting a Counterparty transaction row', async () => {
        const txid = 'ab'.repeat(32);
        const requested = [];
        vi.stubGlobal('fetch', vi.fn(async (input) => {
            const url = new URL(String(input));
            requested.push(url.pathname);
            if (url.pathname === `/v2/bitcoin/transactions/${txid}`) {
                return response({ result: { confirmations: 2 } });
            }
            return response({ error: 'fixture miss' }, 404);
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'bitcoin-regtest',
            explorerUrl: 'http://127.0.0.1:24000',
        });

        await expect(sdk.getTransactionStatus(txid)).resolves.toEqual({
            status: 'confirmed',
            confirmations: 2,
        });
        expect(requested).toEqual([`/v2/bitcoin/transactions/${txid}`]);
        expect(requested).not.toContain(`/v2/transactions/${txid}`);
    });

    it('reads plain DOGE status from the Dogecoin transaction RPC', async () => {
        const txid = '12'.repeat(32);
        const calls = [];
        vi.stubGlobal('fetch', vi.fn(async (_input, init) => {
            const request = JSON.parse(String(init.body));
            calls.push(request);
            return response({
                jsonrpc: '2.0',
                id: request.id,
                result: { txid, confirmations: 3 },
            });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'dogecoin-regtest' });

        await expect(sdk.getTransactionStatus(txid)).resolves.toEqual({
            status: 'confirmed',
            confirmations: 3,
        });
        expect(calls).toEqual([
            expect.objectContaining({
                method: 'getrawtransaction',
                params: { tx_hash: txid, verbose: true },
            }),
        ]);
    });

    it('keeps sequential native balance reads bound to the requested address', async () => {
        const watched = 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF';
        const selected = 'D94TjC9wrAsRApjpr6v9UjRYKTmmyscKLN';
        const txid = '34'.repeat(32);
        let cachedResult = null;
        const fetch = vi.fn(async (_input, init) => {
            const body = JSON.parse(String(init?.body));
            if (body.method === 'getrawtransaction_batch') {
                return response({
                    jsonrpc: '2.0',
                    id: body.id,
                    result: {
                        [txid]: { vout: [{ n: 0, scriptPubKey: { addresses: [watched] } }] },
                    },
                });
            }
            if (init?.cache !== 'no-store' && cachedResult !== null) {
                return response({ jsonrpc: '2.0', id: body.id, result: cachedResult });
            }
            const result = body.params.address === watched
                ? [{ txid, vout: 0, value: 612_300_000_000, confirmations: 10 }]
                : [];
            if (init?.cache !== 'no-store') cachedResult = result;
            return response({ jsonrpc: '2.0', id: body.id, result });
        });
        vi.stubGlobal('fetch', fetch);
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'dogecoin-mainnet' });

        await expect(sdk.getAddress(watched)).resolves.toMatchObject({
            balances: { confirmed: '6123' },
        });
        await expect(sdk.getAddress(selected)).resolves.toMatchObject({
            balances: { confirmed: '0' },
        });
        expect(fetch).toHaveBeenCalledTimes(3);
    });

    it('serves Counterparty order transactions, block matches, and unheld asset lookup', async () => {
        const txid = 'ab'.repeat(32);
        const other = 'cd'.repeat(32);
        const requested = [];
        vi.stubGlobal('fetch', vi.fn(async (input) => {
            const url = new URL(String(input));
            requested.push(url);
            if (url.pathname === `/v2/transactions/${txid}`) return response({
                result: {
                    tx_hash: txid,
                    tx_index: 77,
                    transaction_type: 'order',
                    events: [{ event: 'OPEN_ORDER', params: { tx_index: 77, status: 'open' } }],
                },
            });
            if (url.pathname === '/v2/order_matches') return response({
                result: [{
                    id: `${txid}_${other}`,
                    tx0_index: 77,
                    tx0_hash: txid,
                    tx1_index: 88,
                    tx1_hash: other,
                    tx0_address: 'bc1qcounterpartypayer',
                    tx1_address: 'bc1qcounterpartypayee',
                    forward_asset: 'BTC',
                    forward_quantity_normalized: '0.25',
                    backward_asset: 'UNHELD',
                    backward_quantity: 2,
                    backward_asset_info: { divisible: false },
                    block_index: 100,
                    status: 'pending',
                }],
                result_count: 1,
            });
            if (url.pathname === '/v2/assets/UNHELD') return response({
                result: { asset: 'UNHELD', divisible: false, supply_normalized: '50' },
            });
            return response({ error: 'fixture miss' }, 404);
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'bitcoin-regtest',
            explorerUrl: 'http://127.0.0.1:24000',
        });

        await expect(sdk.getTransaction(txid, 'tx_hash')).resolves.toMatchObject({
            tx_hash: txid,
            actions: [{ action: 'ORDER', action_index: '77', status: 'valid' }],
        });
        await expect(sdk.getOrderMatches('100', 'block')).resolves.toMatchObject({
            data: [{
                action_index: `${txid}_${other}`,
                give_action_index: '88',
                get_action_index: '77',
                give_amount: '0.25',
                get_amount: '2',
                settlement_type: 'coinpay',
            }],
            total: 1,
        });
        await expect(sdk.getTokens('unheld', 'token', { limit: 20 })).resolves.toEqual({
            data: [{
                tick: 'UNHELD',
                supply: '50',
                max_supply: null,
                description: null,
                locked: false,
                divisibility: 0,
            }],
            total: 1,
        });
        expect(requested.find((url) => url.pathname === '/v2/order_matches')
            ?.searchParams.get('block_index')).toBe('100');
    });

    it('serves Dogeparty order transactions, block matches, and unheld asset lookup', async () => {
        const txid = '12'.repeat(32);
        const other = '34'.repeat(32);
        const calls = [];
        vi.stubGlobal('fetch', vi.fn(async (_input, init) => {
            const request = JSON.parse(String(init.body));
            calls.push(request);
            let result = [];
            if (request.method === 'get_transactions') {
                result = [{ tx_hash: txid, tx_index: 19 }];
            } else if (request.method === 'get_orders') {
                result = [{ tx_hash: txid, tx_index: 19, status: 'open' }];
            } else if (request.method === 'get_order_matches') {
                result = [{
                    id: `${txid}_${other}`,
                    tx0_index: 19,
                    tx0_hash: txid,
                    tx1_index: 20,
                    tx1_hash: other,
                    tx0_address: 'nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi',
                    tx1_address: 'neVatF3PnJ55aKqNEaHK64CyE4S2m6hpaZ',
                    forward_asset: 'DOGE',
                    forward_quantity: 25_000_000,
                    backward_asset: 'UNHELD',
                    backward_quantity: 2,
                    status: 'pending',
                    block_index: 100,
                }];
            } else if (request.method === 'get_asset_info') {
                result = [{ asset: 'UNHELD', divisible: false, supply: 50 }];
            }
            return response({ jsonrpc: '2.0', id: request.id, result });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'dogecoin-regtest' });

        await expect(sdk.getTransaction(txid, 'tx_hash')).resolves.toMatchObject({
            tx_hash: txid,
            actions: [{ action: 'ORDER', action_index: '19', status: 'valid' }],
        });
        await expect(sdk.getOrderMatches('100', 'block')).resolves.toMatchObject({
            data: [{
                action_index: `${txid}_${other}`,
                give_action_index: '20',
                get_action_index: '19',
                give_amount: '0.25',
                get_amount: '2',
                settlement_type: 'coinpay',
            }],
        });
        await expect(sdk.getTokens('UNHELD', 'token')).resolves.toMatchObject({
            data: [{ tick: 'UNHELD', divisibility: 0 }],
            total: 1,
        });
        expect(calls.find((call) => call.method === 'get_order_matches')?.params.filters)
            .toEqual({ field: 'block_index', op: '==', value: '100' });
    });

    it('allows every protocol source and no XChain source in connect-src', () => {
        const sources = directivesFor()['connect-src'];
        expect(sources).toEqual(expect.arrayContaining(PARTY_CONNECT_SOURCES));
        expect(sources.some((source) => {
            try {
                return new URL(source).hostname.endsWith('xchain.io');
            } catch {
                return false;
            }
        })).toBe(false);
    });

    it('maps recorded Counterparty BTC and asset rows through walletBalances', async () => {
        const requested = [];
        const balanceBody = {
            ...counterpartyBalances,
            result: [
                ...counterpartyBalances.result,
                {
                    address: 'bc1qwallet1',
                    asset: 'DIVISIBLE',
                    quantity: 123000000,
                    quantity_normalized: '1.23000000',
                    asset_info: { divisible: true, asset_longname: 'Divisible Asset' },
                },
                {
                    address: 'bc1qwallet1',
                    asset: 'INDIVISIBLE',
                    quantity: 7,
                    quantity_normalized: '7',
                    asset_info: { divisible: false },
                },
            ],
            result_count: 3,
        };
        vi.stubGlobal('fetch', vi.fn(async (input) => {
            const url = new URL(String(input));
            requested.push(url.href);
            if (url.pathname.includes('/balances')) return response(balanceBody);
            if (url.pathname.includes('/utxos')) return response(counterpartyUtxos);
            return response({ error: 'fixture miss' }, 404);
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'bitcoin-mainnet' });

        const balances = await aggregate(sdk, 'bitcoin-mainnet', 'bc1qwallet1');

        expect(balances).toEqual({
            native: { tick: 'BTC', quantity: '90000', divisibility: 8, pendingQuantity: '0' },
            tokens: [
                { tick: 'XCP', quantity: '125000000', divisibility: 8, displayName: 'XCP', imageUrl: null },
                { tick: 'DIVISIBLE', quantity: '123000000', divisibility: 8, displayName: 'Divisible Asset', imageUrl: null },
                { tick: 'INDIVISIBLE', quantity: '7', divisibility: 0, displayName: 'INDIVISIBLE', imageUrl: null },
            ],
        });
        expect(requested).toHaveLength(2);
        expect(requested.every((url) => !new URL(url).hostname.endsWith('xchain.io'))).toBe(true);
    });

    it('keeps a recorded Counterparty subasset long name and its stored case', async () => {
        const asset = 'A95428959439794439';
        const assetLongname = 'PWCPTHREE.kid';
        vi.stubGlobal('fetch', vi.fn(async (input) => {
            const url = new URL(String(input));
            if (url.pathname.includes('/balances')) return response({
                result: [{
                    address: 'bc1qwallet1',
                    asset,
                    quantity: 10_000_000_000,
                    quantity_normalized: '100.00000000',
                    asset_info: { asset_longname: assetLongname, divisible: true },
                }],
                result_count: 1,
            });
            if (url.pathname.includes(`/assets/${asset}`)) return response({
                result: { asset, asset_longname: assetLongname, divisible: true },
            });
            return response({ error: 'fixture miss' }, 404);
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'bitcoin-regtest',
            explorerUrl: 'http://127.0.0.1:24000',
        });

        await expect(sdk.getBalances('bc1qwallet1')).resolves.toMatchObject({
            data: [{ tick: asset, displayName: assetLongname }],
        });
        const token = await sdk.getToken(asset);
        expect(token.info.tick).toBe(assetLongname);
        expect(normalizeTokenInfo('bitcoin-regtest', asset, token).canonicalTick)
            .toBe(assetLongname);
    });

    it('accepts Counterparty status.confirmed UTXOs without weakening malformed-row checks', async () => {
        let utxos = {
            result: [
                { txid: 'aa'.repeat(32), vout: 0, value: 90000, status: { confirmed: true } },
                { txid: 'bb'.repeat(32), vout: 1, value: 1000, status: { confirmed: false } },
            ],
        };
        vi.stubGlobal('fetch', vi.fn(async (input) => {
            const url = new URL(String(input));
            if (url.pathname.includes('/utxos')) return response(utxos);
            return response({ error: 'fixture miss' }, 404);
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'bitcoin-mainnet' });

        await expect(sdk.getAddress('bc1qwallet1')).resolves.toMatchObject({
            balances: { confirmed: '0.0009', pending: '0.00001' },
        });
        utxos = { result: [{ value: 1, status: { confirmed: 'yes' } }] };
        await expect(sdk.getAddress('bc1qwallet2')).rejects.toThrow('invalid balance row');
    });

    it('marks a malformed BTC read unavailable instead of manufacturing zero', async () => {
        vi.stubGlobal('fetch', vi.fn(async (input) => {
            const url = new URL(String(input));
            if (url.pathname.includes('/balances')) return response(counterpartyBalances);
            if (url.pathname.includes('/utxos')) return response({ result: null });
            return response({ error: 'fixture miss' }, 404);
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'bitcoin-mainnet' });

        const balances = await aggregate(sdk, 'bitcoin-mainnet', 'bc1qwallet1');

        expect(balances.native).toBeNull();
        expect(balances.unavailable).toContain('native');
        expect(balances.unavailableReason).toContain('returned no balance rows');
        expect(balances.tokens).toEqual([
            { tick: 'XCP', quantity: '125000000', divisibility: 8, displayName: 'XCP', imageUrl: null },
        ]);
    });

    it('keeps Dogeparty tokens when every DOGE coin source fails', async () => {
        const requested = [];
        const replay = dogepartyFetch(requested);
        vi.stubGlobal('fetch', vi.fn(async (input, init) => {
            const url = new URL(typeof input === 'string' ? input : input.url);
            if (url.pathname.includes('/balances/') || init?.method === 'POST') return replay(input, init);
            return response({ error: 'rate limited' }, 429);
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'dogecoin-mainnet' });

        const tokens = await sdk.getBalances(dogepartyReplay.address);
        expect(tokens.data.map((row) => row.tick)).toContain('XDP');
        await expect(sdk.getAddress(dogepartyReplay.address)).rejects.toBeTruthy();
    });

    it('maps recorded Dogeparty DOGE and divisible assets through walletBalances', async () => {
        const requested = [];
        vi.stubGlobal('fetch', dogepartyFetch(requested));
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'dogecoin-mainnet' });

        const balances = await aggregate(sdk, 'dogecoin-mainnet', dogepartyReplay.address);

        expect(balances).toEqual({
            native: {
                tick: 'DOGE',
                quantity: '1250000000',
                divisibility: 8,
                pendingQuantity: '25000000',
            },
            tokens: [
                { tick: 'XDP', quantity: '250000000', divisibility: 8, displayName: 'XDP', imageUrl: null },
                {
                    tick: 'PWFIXTURE',
                    quantity: '1200000000',
                    divisibility: 8,
                    displayName: 'PWFIXTURE.TEST',
                    imageUrl: null,
                },
            ],
        });
        expect(requested.some((url) => url.includes('/api/balances/'))).toBe(true);
        expect(requested.every((url) => !new URL(url).hostname.endsWith('xchain.io'))).toBe(true);
    });

    it('keeps a recorded Dogeparty subasset long name and its stored case', async () => {
        const asset = 'A10222870309988518608';
        const assetLongname = 'PWXDPTHREE.kid';
        vi.stubGlobal('fetch', vi.fn(async (_input, init) => {
            const request = JSON.parse(String(init?.body));
            if (request.method === 'get_balances') return response({
                jsonrpc: '2.0',
                id: request.id,
                result: [{
                    address: dogepartyReplay.address,
                    asset,
                    asset_longname: assetLongname,
                    quantity: '10000000000',
                    divisible: true,
                }],
            });
            if (request.method === 'get_asset_info') return response({
                jsonrpc: '2.0',
                id: request.id,
                result: [{ asset, asset_longname: assetLongname, divisible: true }],
            });
            return response({ jsonrpc: '2.0', id: request.id, result: [] });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'dogecoin-regtest',
            explorerUrl: 'http://127.0.0.1:24005/rpc/',
        });

        await expect(sdk.getBalances(dogepartyReplay.address)).resolves.toMatchObject({
            data: [{ tick: asset, displayName: assetLongname }],
        });
        const token = await sdk.getToken(asset);
        expect(token.info.tick).toBe(assetLongname);
        expect(normalizeTokenInfo('dogecoin-regtest', asset, token).canonicalTick)
            .toBe(assetLongname);
    });

    it('maps a Dogecoin Core regtest address before reading its native balance', async () => {
        const calls = [];
        vi.stubGlobal('fetch', vi.fn(async (input, init) => {
            const body = JSON.parse(String(init?.body));
            calls.push({ url: String(input), body });
            return response({ jsonrpc: '2.0', id: body.id, result: [] });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'dogecoin-regtest',
            explorerUrl: 'http://127.0.0.1:24005/rpc/',
        });

        await expect(sdk.getAddress('mjmjYeG61VRQcnTeWTcA1ehMTNeWVp2DQp')).resolves.toMatchObject({
            balances: { confirmed: '0', pending: '0' },
        });
        expect(calls).toHaveLength(1);
        expect(calls[0].body).toMatchObject({
            method: 'get_unspent_txouts',
            params: { address: 'nYSwWrrfRrMAFejpZJGnyuEviPAPvM3Mc1', unconfirmed: true },
        });
    });

    it('uses only regtest RPC servers and exposes them in server settings', async () => {
        const calls = [];
        vi.stubGlobal('fetch', vi.fn(async (input, init) => {
            const body = JSON.parse(String(init?.body));
            calls.push({ url: String(input), body });
            return response({ jsonrpc: '2.0', id: body.id, result: [] });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'dogecoin-regtest' });

        await expect(sdk.getBalances('nYSwWrrfRrMAFejpZJGnyuEviPAPvM3Mc1')).resolves.toMatchObject({ data: [] });
        expect(calls).toHaveLength(1);
        expect(calls[0]).toMatchObject({
            url: 'http://127.0.0.1:24005/rpc/',
            body: { method: 'get_balances' },
        });
        expect(partyServerSettings('bitcoin-regtest')).toMatchObject({
            protocol: 'counterparty',
            defaultUrl: 'http://127.0.0.1:24000',
        });
        expect(partyServerSettings('dogecoin-regtest')).toMatchObject({
            protocol: 'dogeparty',
            defaultUrl: 'http://127.0.0.1:24005/rpc/',
            fields: [
                {
                    field: 'explorerUrl',
                    defaultUrl: 'http://127.0.0.1:24005/rpc/',
                    label: 'Dogeparty API server',
                },
                {
                    field: 'encoderUrl',
                    defaultUrl: 'http://127.0.0.1:28335',
                    label: 'Dogecoin node for broadcasts',
                },
            ],
        });
        expect(partyServerSettings('dogecoin-mainnet').fields).toHaveLength(1);
        expect(partyServerSettings('dogecoin-testnet').fields).toHaveLength(1);
    });

    it('routes custom Dogeparty regtest reads and broadcasts through their selected servers', async () => {
        const calls = [];
        vi.stubGlobal('fetch', vi.fn(async (input, init) => {
            const url = String(input);
            calls.push({ url, init });
            const body = JSON.parse(String(init?.body));
            if (body.method === 'sendrawtransaction') {
                return response({ jsonrpc: '1.0', id: body.id, result: 'f'.repeat(64), error: null });
            }
            if (body.method === 'get_running_info') {
                return response({
                    jsonrpc: '2.0',
                    id: body.id,
                    result: { last_block: { block_index: 1 } },
                });
            }
            return response({ jsonrpc: '2.0', id: body.id, result: [] });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'dogecoin-regtest',
            explorerUrl: 'https://regtest-dogeparty.example/custom/rpc/',
            encoderUrl: 'https://regtest-dogecoin.example/core/',
        });

        await sdk.getBalances('nYSwWrrfRrMAFejpZJGnyuEviPAPvM3Mc1');
        await sdk.getBalances('nYSwWrrfRrMAFejpZJGnyuEviPAPvM3Mc1');
        await sdk.getAddress('nYSwWrrfRrMAFejpZJGnyuEviPAPvM3Mc1');
        await sdk.getStatus();
        await expect(sdk.encoder.broadcastTx('00', {
            source: 'nYSwWrrfRrMAFejpZJGnyuEviPAPvM3Mc1',
        })).resolves.toEqual({ txid: 'f'.repeat(64) });
        await sdk.getBalances('nYSwWrrfRrMAFejpZJGnyuEviPAPvM3Mc1');

        expect(calls.some(({ url }) => url === 'https://regtest-dogeparty.example/custom/rpc/')).toBe(true);
        expect(calls.filter(({ init }) => JSON.parse(String(init.body)).method === 'get_balances'))
            .toHaveLength(2);
        const broadcast = calls.find(({ url }) => url === 'https://regtest-dogecoin.example/core');
        expect(JSON.parse(String(broadcast?.init.body))).toMatchObject({
            method: 'sendrawtransaction',
            params: ['00'],
        });
        expect(calls.some(({ url }) => url.includes('/api/send_tx'))).toBe(false);
    });

    it('leaves unlocked protocol assets uncapped and caps locked assets at current supply', async () => {
        let locked = false;
        vi.stubGlobal('fetch', vi.fn(async () => response({
            result: {
                asset: locked ? 'LOCKED' : 'OPEN',
                divisible: true,
                supply: locked ? '9.00000000' : '7.00000000',
                locked,
            },
        })));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'bitcoin-regtest',
            explorerUrl: 'http://127.0.0.1:24000',
        });

        const open = await sdk.getToken('OPEN');
        expect(open).toMatchObject({
            supply: { current: '7.00000000', max: null },
            locks: { mint: false },
        });
        expect(normalizeTokenInfo('bitcoin-regtest', 'OPEN', open).maxSupply).toBeNull();
        locked = true;
        const closed = await sdk.getToken('LOCKED');
        expect(closed).toMatchObject({
            supply: { current: '9.00000000', max: '9.00000000' },
            locks: { mint: true },
        });
        expect(normalizeTokenInfo('bitcoin-regtest', 'LOCKED', closed).maxSupply)
            .toBe('9.00000000');
    });

    it('answers reachability probes from one protocol server read', async () => {
        const fetch = vi.fn(async () => new Response(JSON.stringify({
            network_info: { mainnet: { block_height: 123 } },
        }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        }));
        vi.stubGlobal('fetch', fetch);
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'bitcoin-mainnet' });

        await expect(sdk.encoder.ping()).resolves.toBe(true);
        await expect(sdk.hub.ping()).resolves.toBe(true);
        await expect(sdk.getStatus()).resolves.toEqual({
            last_block: { BTC: 123 },
            chain_tip: { BTC: 123 },
            last_block_time: { BTC: 123 },
        });
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(new URL(String(fetch.mock.calls[0][0])).hostname.endsWith('xchain.io')).toBe(false);
    });

    it('serves only local key helpers on an unmapped chain', async () => {
        const fetch = vi.fn();
        vi.stubGlobal('fetch', fetch);
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'litecoin-mainnet' });

        expect(typeof sdk.wallet.deriveAddress).toBe('function');
        await expect(sdk.getBalances('ltc1qexample')).rejects.toMatchObject({
            code: 'PARTY_UNSUPPORTED',
            network: 'litecoin-mainnet',
        });
        await expect(sdk.getAddress('ltc1qexample')).rejects.toMatchObject({ code: 'PARTY_UNSUPPORTED' });
        expect(sdk.wallet.broadcastTx).toBeUndefined();
        expect(fetch).not.toHaveBeenCalled();
    });

    it('routes WIF import and Bitcoin network reads to local wallet helpers', () => {
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'bitcoin-mainnet' });

        expect(sdk.wallet.importWIF('fixture-wif')).toEqual({
            wif: 'fixture-wif',
            publicKeyHex: '02fixture',
            compressed: true,
        });
        expect(sdk.wallet.getBitcoinNetwork()).toEqual({
            name: 'bitcoin-mainnet',
            dustThreshold: 546,
        });
    });

    it('keeps unknown wallet methods absent and known missing helpers fail closed', async () => {
        class MissingLocalHelperSDK extends LocalXChainSDK {
            constructor(options) {
                super(options);
                delete this.wallet.validateAddress;
            }
        }
        const sdk = createPartySdkFactory(MissingLocalHelperSDK)({ network: 'bitcoin-mainnet' });

        expect(sdk.wallet.methodAddedUpstream).toBeUndefined();
        expect('methodAddedUpstream' in sdk.wallet).toBe(false);
        expect(sdk.wallet.broadcastTx).toBeUndefined();
        expect('broadcastTx' in sdk.wallet).toBe(false);
        await expect(sdk.wallet.validateAddress('bc1qexample')).rejects.toMatchObject({
            code: 'PARTY_UNSUPPORTED',
            method: 'wallet.validateAddress',
        });
    });

    it('keeps unknown explorer methods absent and routes fresh action details', async () => {
        const orderHash = 'a'.repeat(64);
        const dispenserHash = 'b'.repeat(64);
        vi.stubGlobal('fetch', vi.fn(async (input) => {
            const url = new URL(String(input));
            if (url.pathname === `/v2/orders/${orderHash}`) {
                return response({ result: {
                    tx_hash: orderHash,
                    give_asset: 'XCP',
                    get_asset: 'BTC',
                    give_quantity: 100000000,
                    get_quantity: 200000,
                    give_remaining: 100000000,
                    get_remaining: 200000,
                    status: 'open',
                } });
            }
            if (url.pathname === `/v2/orders/${dispenserHash}`) return response({}, 404);
            if (url.pathname === `/v2/dispensers/${dispenserHash}`) {
                return response({ result: {
                    tx_hash: dispenserHash,
                    asset: 'XCP',
                    give_quantity: 100000000,
                    escrow_quantity: 500000000,
                    give_remaining: 500000000,
                    satoshirate: 100000,
                    status: 0,
                    source: 'bc1qowner',
                } });
            }
            return response({ error: 'fixture miss' }, 404);
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'bitcoin-mainnet' });
        const fallback = vi.fn();

        expect(sdk.explorer.methodAddedUpstream).toBeUndefined();
        expect('methodAddedUpstream' in sdk.explorer).toBe(false);
        await expect(explorerReadFresh(sdk, `/action/${orderHash}`, fallback))
            .resolves.toMatchObject({ action_index: orderHash, current_status: 'open' });
        await expect(explorerReadFresh(sdk, `/action/${dispenserHash}`, fallback))
            .resolves.toMatchObject({
                action: { action_index: dispenserHash, current_status: 'open' },
                dispenser: { action_index: dispenserHash, current_status: 'open' },
            });
        expect(fallback).not.toHaveBeenCalled();
    });

    it('maps Counterparty owned assets and holder pages to wallet rows', async () => {
        const requested = [];
        vi.stubGlobal('fetch', vi.fn(async (input) => {
            const url = new URL(String(input));
            requested.push(url);
            if (url.pathname.endsWith('/assets/owned')) {
                return response({ result: [{
                    asset: 'PARENT',
                    supply: 12500000000,
                    supply_normalized: '125.00000000',
                    divisible: true,
                    locked: false,
                    description: 'Parent asset',
                }] });
            }
            if (url.pathname.endsWith('/holders')) {
                if (url.searchParams.get('cursor') === 'next') {
                    return response({
                        result: [{ address: 'bc1qholder3', quantity: 100000000, quantity_normalized: '1.00000000' }],
                        next_cursor: null,
                        result_count: 1,
                    });
                }
                return response({ result: [
                    { address: 'bc1qholder1', quantity: 250000000, quantity_normalized: '2.50000000' },
                    { address: 'bc1qholder2', quantity: 300000000, quantity_normalized: '3.00000000' },
                ], next_cursor: 'next', result_count: 2 });
            }
            return response({ error: 'fixture miss' }, 404);
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'bitcoin-mainnet' });

        await expect(sdk.getTokens('bc1qowner', 'address', { limit: 10 })).resolves.toEqual({
            data: [{
                tick: 'PARENT',
                supply: '125.00000000',
                max_supply: null,
                description: 'Parent asset',
                locked: false,
                divisibility: 8,
            }],
            total: 1,
        });
        await expect(sdk.getHolders('PARENT', { page: 2, limit: 2 })).resolves.toEqual({
            data: [{
                address: 'bc1qholder3',
                amount: '1.00000000',
                quantity: 100000000,
                quantity_normalized: '1.00000000',
            }],
            total: 3,
            page: 2,
            limit: 2,
        });
        expect(requested.map((url) => `${url.pathname}${url.search}`)).toEqual([
            '/v2/addresses/bc1qowner/assets/owned?limit=10&offset=0&verbose=true',
            '/v2/assets/PARENT/holders?limit=1000&verbose=true',
            '/v2/assets/PARENT/holders?cursor=next&limit=1000&verbose=true',
        ]);
    });

    it('maps Dogeparty issuers and holders back to wallet regtest addresses', async () => {
        const walletAddress = 'mjmjYeG61VRQcnTeWTcA1ehMTNeWVp2DQp';
        const protocolAddress = 'nYSwWrrfRrMAFejpZJGnyuEviPAPvM3Mc1';
        const calls = [];
        vi.stubGlobal('fetch', vi.fn(async (input, init) => {
            const body = JSON.parse(String(init?.body));
            calls.push({ url: String(input), body });
            if (body.method === 'get_issuances') {
                return response({ jsonrpc: '2.0', id: body.id, result: [{
                    asset: 'PARENT',
                    issuer: protocolAddress,
                    divisible: true,
                    locked: false,
                    description: 'Parent asset',
                }] });
            }
            if (body.method === 'get_balances') {
                return response({ jsonrpc: '2.0', id: body.id, result: [{
                    address: protocolAddress,
                    asset: 'PARENT',
                    quantity: 250000000,
                    divisible: true,
                }] });
            }
            if (body.method === 'get_asset_info') {
                return response({ jsonrpc: '2.0', id: body.id, result: [{
                    asset: 'PARENT',
                    issuer: protocolAddress,
                    divisible: true,
                    supply: '2.50000000',
                }] });
            }
            return response({ jsonrpc: '2.0', id: body.id, result: [] });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'dogecoin-regtest' });

        await expect(sdk.getTokens(walletAddress, 'address')).resolves.toMatchObject({
            data: [{ tick: 'PARENT', description: 'Parent asset', divisibility: 8 }],
            total: 1,
        });
        await expect(sdk.getHolders('PARENT')).resolves.toMatchObject({
            data: [{ address: walletAddress, amount: '2.5' }],
            total: 1,
        });
        await expect(sdk.getToken('PARENT')).resolves.toMatchObject({
            issuer: walletAddress,
            info: { owner: walletAddress },
        });
        expect(calls.find(({ body }) => body.method === 'get_issuances')?.body.params.filters)
            .toEqual({ field: 'issuer', op: '==', value: protocolAddress });
        expect(calls.find(({ body }) => body.method === 'get_balances')?.body.params.filters)
            .toEqual({ field: 'asset', op: '==', value: 'PARENT' });
    });

    it('refreshes Dogeparty ownership and supply after transfer and mint before reset', async () => {
        const walletAddress = 'mjmjYeG61VRQcnTeWTcA1ehMTNeWVp2DQp';
        const protocolAddress = 'nYSwWrrfRrMAFejpZJGnyuEviPAPvM3Mc1';
        const nextOwner = 'neVatF3PnJ55aKqNEaHK64CyE4S2m6hpaZ';
        const calls = [];
        let afterTransferAndMint = false;
        vi.stubGlobal('fetch', vi.fn(async (_input, init) => {
            const body = JSON.parse(String(init?.body));
            calls.push(body);
            if (body.method === 'get_issuances') return response({
                jsonrpc: '2.0',
                id: body.id,
                result: [
                    {
                        asset: 'PWVJHMRLLHNN',
                        issuer: protocolAddress,
                        supply: 20,
                        divisible: false,
                        locked: false,
                        description: 'Minted one block later',
                    },
                    {
                        asset: 'A124395760677108835',
                        issuer: protocolAddress,
                        supply: 5,
                        divisible: false,
                        locked: false,
                        description: 'Transferred one block later',
                    },
                ],
            });
            if (body.method === 'get_asset_info') {
                return response({
                    jsonrpc: '2.0',
                    id: body.id,
                    result: body.params.assets.map((asset) => ({
                        asset,
                        ...(afterTransferAndMint
                            ? (asset === 'PWVJHMRLLHNN'
                                ? { issuer: protocolAddress, supply: 24 }
                                : { issuer: nextOwner, supply: 5 })
                            : { issuer: protocolAddress, supply: asset === 'PWVJHMRLLHNN' ? 20 : 5 }),
                        divisible: false,
                        locked: false,
                        description: 'Current asset metadata',
                    })),
                });
            }
            if (body.method === 'get_balances') return response({
                jsonrpc: '2.0',
                id: body.id,
                result: [
                    { address: protocolAddress, asset: 'PWVJHMRLLHNN', quantity: 24, divisible: false },
                    { address: protocolAddress, asset: 'A124395760677108835', quantity: 5, divisible: false },
                ],
            });
            return response({ jsonrpc: '2.0', id: body.id, result: [] });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'dogecoin-regtest' });
        const sdkRegistry = { get: () => sdk };
        await listOwnedTokens({
            sdkRegistry,
            chainId: 'dogecoin-regtest',
            address: walletAddress,
        });
        afterTransferAndMint = true;
        const rows = await listOwnedTokens({
            sdkRegistry,
            chainId: 'dogecoin-regtest',
            address: walletAddress,
        });
        const resettable = resettableOwnedTokens({
            batches: [{
                chainId: 'dogecoin-regtest',
                source: { id: 'address-1', address: walletAddress },
                rows,
            }],
            balances: {
                'dogecoin-regtest': [{
                    address: walletAddress,
                    balances: {
                        tokens: [
                            { tick: 'PWVJHMRLLHNN', quantity: '24' },
                            { tick: 'A124395760677108835', quantity: '5' },
                        ],
                    },
                }],
            },
        });

        expect(rows.map(({ tick, totalSupply }) => ({ tick, totalSupply }))).toEqual([
            { tick: 'PWVJHMRLLHNN', totalSupply: '24' },
        ]);
        expect(resettable.map(({ tick, totalSupply }) => ({ tick, totalSupply }))).toEqual([
            { tick: 'PWVJHMRLLHNN', totalSupply: '24' },
        ]);
        expect(calls.filter(({ method, params }) => (
            method === 'get_asset_info' && params.assets.length === 2
        ))).toHaveLength(2);
    });

    it('quotes the Counterparty dividend fee in XCP for every paid holder', async () => {
        const source = 'bc1qsource';
        vi.stubGlobal('fetch', vi.fn(async (input) => {
            const url = new URL(String(input));
            if (url.pathname === '/v2/assets/HOLDER/holders') {
                return response({
                    result: [{
                        address: 'bc1qrecipient',
                        quantity: '10',
                        quantity_normalized: '10',
                        divisible: false,
                    }, {
                        address: source,
                        quantity: '10',
                        quantity_normalized: '10',
                        divisible: false,
                    }, {
                        address: 'bc1qroundstozero',
                        quantity: '1',
                        quantity_normalized: '0.00000001',
                        divisible: true,
                    }],
                    next_cursor: null,
                });
            }
            if (url.pathname === '/v2/assets/XCP') {
                return response({ result: { asset: 'XCP', divisible: true } });
            }
            return response({ error: 'fixture miss' }, 404);
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'bitcoin-regtest',
            explorerUrl: 'http://127.0.0.1:24000',
        });
        const actionData = {
            action: 'DIVIDEND',
            params: { VERSION: '0', TICK: 'HOLDER', DIVIDEND_TICK: 'XCP', AMOUNT: '0.1' },
        };

        await expect(sdk.quoteNativeFee(actionData, { source })).resolves.toEqual({
            supported: true,
            valid: true,
            xchainFee: '0.0002',
        });
        await expect(sdk.preflight(
            'DIVIDEND|0|HOLDER|XCP|0.1',
            { source },
        )).resolves.toMatchObject({
            verdict: 'pass',
            quote: { supported: true, valid: true, xchainFee: '0.0002' },
        });
    });

    it('quotes the Dogeparty dividend fee in XDP for every paid holder', async () => {
        const source = 'mjmjYeG61VRQcnTeWTcA1ehMTNeWVp2DQp';
        const recipient = 'nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi';
        vi.stubGlobal('fetch', vi.fn(async (_input, init) => {
            const request = JSON.parse(String(init?.body));
            if (request.method === 'get_balances') {
                return response({ jsonrpc: '2.0', id: request.id, result: [{
                    address: recipient,
                    asset: 'HOLDER',
                    quantity: 10,
                    divisible: false,
                }] });
            }
            if (request.method === 'get_asset_info') {
                return response({ jsonrpc: '2.0', id: request.id, result: [{
                    asset: 'XDP',
                    divisible: true,
                }] });
            }
            return response({ jsonrpc: '2.0', id: request.id, result: [] });
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'dogecoin-regtest' });
        const actionData = {
            action: 'DIVIDEND',
            params: { VERSION: '0', TICK: 'HOLDER', DIVIDEND_TICK: 'XDP', AMOUNT: '0.1' },
        };

        await expect(sdk.quoteNativeFee(actionData, { source })).resolves.toEqual({
            supported: true,
            valid: true,
            xchainFee: '0.0002',
        });
        await expect(sdk.preflight(
            'DIVIDEND|0|HOLDER|XDP|0.1',
            { source },
        )).resolves.toMatchObject({
            verdict: 'pass',
            quote: { supported: true, valid: true, xchainFee: '0.0002' },
        });
    });

    it('refuses an unknown method without touching the network', async () => {
        const fetch = vi.fn();
        vi.stubGlobal('fetch', fetch);
        const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'bitcoin-mainnet' });

        await expect(sdk.methodAddedUpstream()).rejects.toMatchObject({
            code: 'PARTY_UNSUPPORTED',
            method: 'methodAddedUpstream',
        });
        expect(sdk.wallet.broadcastTx).toBeUndefined();
        expect(fetch).not.toHaveBeenCalled();
    });
});
