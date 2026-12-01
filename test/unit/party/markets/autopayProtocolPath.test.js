// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, describe, expect, it, vi } from 'vitest';

import { CoinpayAutopayWatcher } from '../../../../packages/core/src/notifications/CoinpayAutopayWatcher.js';
import { _resetCoinpayBatching } from '../../../../packages/core/src/flows/coinpayQueries.js';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';

const ORDER_TXID = '12'.repeat(32);
const OTHER_TXID = '34'.repeat(32);
const MATCH_ID = `${ORDER_TXID}_${OTHER_TXID}`;
const BITCOIN_PAYER = 'bc1qpartywalletautopaypayer';
const DOGE_PAYER = 'mjhmwsnGRjnu3kyantFW4gzJbRWwYQAug4';
const DOGE_PROTOCOL_PAYER = 'nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi';
const DOGE_PROTOCOL_PAYEE = 'neVatF3PnJ55aKqNEaHK64CyE4S2m6hpaZ';

class LocalSdk {
    constructor(options) {
        this.wallet = {
            deriveAddress: () => '',
            importWIF: () => ({}),
            signPsbt: () => ({}),
            decomposePsbt: () => ({}),
            txidOf: () => '',
            validateAddress: () => ({ valid: true }),
            getBitcoinNetwork: () => ({ name: options.network }),
        };
        this.auth = {
            signMessage: () => '',
            verifyMessage: () => ({ valid: true }),
            generateChallenge: () => '',
        };
    }
}

function json(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

function rawMatch(protocol, expiry) {
    return {
        id: MATCH_ID,
        tx0_index: 77,
        tx0_hash: ORDER_TXID,
        tx1_index: 88,
        tx1_hash: OTHER_TXID,
        tx0_address: protocol === 'dogeparty' ? DOGE_PROTOCOL_PAYER : BITCOIN_PAYER,
        tx1_address: protocol === 'dogeparty' ? DOGE_PROTOCOL_PAYEE : 'bc1qpartywalletautopaypayee',
        forward_asset: protocol === 'dogeparty' ? 'DOGE' : 'BTC',
        forward_quantity: 500_000,
        forward_quantity_normalized: '0.005',
        backward_asset: 'UNHELD',
        backward_quantity: 1,
        backward_quantity_normalized: '1',
        backward_asset_info: { divisible: false },
        block_index: 100,
        match_expire_index: expiry,
        status: 'pending',
    };
}

function counterpartyFetch(expiry, tip) {
    const match = rawMatch('counterparty', expiry);
    return vi.fn(async (input) => {
        const url = new URL(String(input));
        if (url.pathname === '/v2/') return json({
            result: { counterparty_height: tip, backend_height: tip, network: 'regtest' },
        });
        if (url.pathname === `/v2/transactions/${ORDER_TXID}`) return json({
            result: {
                tx_hash: ORDER_TXID,
                tx_index: 77,
                transaction_type: 'order',
                events: [{ event: 'OPEN_ORDER', params: { tx_index: 77, status: 'open' } }],
            },
        });
        if (url.pathname === '/v2/order_matches') return json({ result: [match], result_count: 1 });
        return json({ error: 'fixture miss' }, 404);
    });
}

function dogepartyFetch(expiry, tip) {
    const match = rawMatch('dogeparty', expiry);
    return vi.fn(async (_input, init) => {
        const request = JSON.parse(String(init.body));
        const filters = Array.isArray(request.params?.filters)
            ? request.params.filters
            : [request.params?.filters].filter(Boolean);
        let result = [];
        if (request.method === 'get_running_info') result = { last_block: { block_index: tip } };
        else if (request.method === 'fee_per_kb') result = 1000;
        else if (request.method === 'get_transactions') result = [{ tx_hash: ORDER_TXID, tx_index: 77 }];
        else if (request.method === 'get_orders') result = [{ tx_hash: ORDER_TXID, tx_index: 77, status: 'open' }];
        else if (request.method === 'get_order_matches') {
            const field = filters[0]?.field;
            result = field === 'tx1_address' ? [] : [match];
        }
        return json({ jsonrpc: '2.0', id: request.id, result });
    });
}

function makeVault({ chainId, coin, sourceAddress }) {
    const consent = {
        schemaVersion: 1,
        id: `${chainId}::${ORDER_TXID}`,
        walletId: 'wallet-1',
        chainId,
        sourceAddress,
        txid: ORDER_TXID,
        orderActionIndex: null,
        giveCoinAmount: '0.05',
        getTick: 'UNHELD',
        getAmount: '10',
        autopay: true,
        payments: [],
        createdAt: new Date(0).toISOString(),
    };
    const consents = new Map([[consent.id, consent]]);
    const leases = new Map();
    return {
        consents,
        autopayOrders: {
            get: vi.fn(async (id) => consents.get(id) ?? null),
            list: vi.fn(async () => [...consents.values()]),
            put: vi.fn(async (row) => { consents.set(row.id, row); }),
        },
        autopayLeases: {
            get: vi.fn(async (id) => leases.get(id) ?? null),
            put: vi.fn(async (row) => { leases.set(row.id, row); }),
        },
        pendingTxs: { list: vi.fn(async () => []) },
        wallets: { get: vi.fn(async () => ({ id: 'wallet-1', importedKeys: [] })) },
        accounts: { get: vi.fn(async () => ({ id: 'account-1', walletId: 'wallet-1' })) },
        addresses: {
            list: vi.fn(async () => [{
                id: 'address-1',
                accountId: 'account-1',
                source: 'hd',
                chain: coin,
                network: 'regtest',
                address: sourceAddress,
                publicKey: '02ab',
                derivationPath: "m/44'/1'/0'/0/0",
            }]),
        },
    };
}

async function drive(protocol, expiry) {
    const tip = 101;
    const chainId = protocol === 'counterparty' ? 'bitcoin-regtest' : 'dogecoin-regtest';
    const coin = protocol === 'counterparty' ? 'bitcoin' : 'dogecoin';
    const sourceAddress = protocol === 'counterparty' ? BITCOIN_PAYER : DOGE_PAYER;
    vi.stubGlobal('fetch', protocol === 'counterparty'
        ? counterpartyFetch(expiry, tip)
        : dogepartyFetch(expiry, tip));
    const sdk = createPartySdkFactory(LocalSdk)({
        network: chainId,
        ...(protocol === 'counterparty' ? { explorerUrl: 'http://127.0.0.1:24000' } : {}),
    });
    const vault = makeVault({ chainId, coin, sourceAddress });
    const sdkRegistry = { get: vi.fn(() => sdk) };
    const chainRegistry = {
        get: vi.fn(() => ({ coin })),
        chainIdFor: vi.fn((candidateCoin, network) => (
            candidateCoin === coin && network === 'regtest' ? chainId : null
        )),
    };
    const coinpayAction = vi.fn(async ({ onProgress }) => {
        onProgress?.('broadcast');
        return { txid: 'autopay-txid' };
    });
    const notify = vi.fn(async () => {});
    const watcher = new CoinpayAutopayWatcher({
        vault,
        sdkRegistry,
        chainRegistry,
        getSigner: () => ({ id: 'signer-1' }),
        getSettings: async () => ({ notifications: { incomingReceipts: true } }),
        notify,
        shellKind: 'web',
        coinpayAction,
        logger: { debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
    });
    await watcher.pollOnce();
    return { coinpayAction, notify, sdk, vault };
}

afterEach(() => {
    _resetCoinpayBatching();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('PartyWallet auto pay protocol path', () => {
    it.each(['counterparty', 'dogeparty'])(
        'pays a depth-confirmed pending %s match through the real watcher and policy',
        async (protocol) => {
            const { coinpayAction, notify, sdk, vault } = await drive(protocol, 200);

            expect(notify).toHaveBeenCalledWith(expect.objectContaining({ kind: 'coinpay-autopaid' }));
            expect([...vault.consents.values()][0].orderActionIndex).toBe('77');
            const status = await sdk.getStatus();
            expect(Object.values(status.last_block)).toContain(101);
            expect(coinpayAction).toHaveBeenCalledTimes(1);
            expect(coinpayAction.mock.calls[0][0]).toMatchObject({
                orderMatchActionIndex: MATCH_ID,
                coinAmount: '500000',
            });
            expect([...vault.consents.values()][0]).toMatchObject({
                orderActionIndex: '77',
                payments: [{ orderMatchActionIndex: MATCH_ID, txid: 'autopay-txid' }],
            });
        },
    );

    it.each(['counterparty', 'dogeparty'])(
        'skips a pending %s match at its expiry block',
        async (protocol) => {
            const { coinpayAction, vault } = await drive(protocol, 101);

            expect(coinpayAction).not.toHaveBeenCalled();
            expect([...vault.consents.values()][0].payments).toEqual([]);
        },
    );
});
