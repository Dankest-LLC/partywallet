// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// A Dogecoin chain's SDK is the Dogeparty query client, which takes one params
// object and has no `getAddress`. These tests run the wallet balance flows over
// a real client whose fetch replays the recorded fixture, so the native DOGE
// row and the token rows come from the same code a wallet runs.

import { readFileSync } from 'node:fs';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { addressBalances, walletBalances } from '../../../../../packages/core/src/flows/balances.js';
import { createPartySdkFactory } from '../../../../../packages/party/src/sdk/createPartySdkFactory.js';

const fixture = JSON.parse(readFileSync('test/fixtures/dogeparty/query/replay.json', 'utf8'));

const ADDRESS = fixture.address;
const CHAIN_ID = 'dogecoin-mainnet';
const EXPLORER = 'https://dogeparty.tokenscan.io';
class LocalXChainSDK {
    constructor() {
        this.wallet = {};
        this.auth = {};
    }
}

function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

function replayFetch({ explorerStatus, balancesRows } = {}) {
    const requested = [];
    const fetch = async (input, init) => {
        const url = new URL(typeof input === 'string' ? input : input.url);
        requested.push(url.href);
        const method = init?.method ?? 'GET';
        if (url.origin === EXPLORER && explorerStatus) {
            return jsonResponse({ error: 'fixture explorer down' }, explorerStatus);
        }
        if (balancesRows && url.origin === EXPLORER && url.pathname === `/api/balances/${ADDRESS}`) {
            return jsonResponse({ data: balancesRows, total: balancesRows.length });
        }
        const exchange = fixture.exchanges.find(
            (e) => e.method === method && e.path === url.pathname && e.response !== undefined,
        );
        if (!exchange) return jsonResponse({ error: `no replay for ${method} ${url.pathname}` }, 404);
        return jsonResponse(exchange.response);
    };
    return { fetch, requested };
}

function setup(replayOptions) {
    const replay = replayFetch(replayOptions);
    vi.stubGlobal('fetch', replay.fetch);
    const client = createPartySdkFactory(LocalXChainSDK)({ network: CHAIN_ID });
    const sdkRegistry = { get: () => client };
    const descriptor = { id: CHAIN_ID, coin: 'dogecoin', networkKind: 'mainnet' };
    const chainRegistry = {
        chainIdFor: (coin, network) => (
            coin === 'dogecoin' && network === 'mainnet' ? CHAIN_ID : null
        ),
        descriptorFor: (chainId) => (chainId === CHAIN_ID ? descriptor : null),
    };
    const vault = {
        wallets: { get: async () => ({ id: 'w1', importedKeys: [] }) },
        accounts: { findBy: async () => [{ id: 'acct-1', walletId: 'w1' }] },
        addresses: {
            list: async () => [{
                id: 'addr-1',
                accountId: 'acct-1',
                chain: 'dogecoin',
                network: 'mainnet',
                addressType: 'p2pkh',
                derivationPath: "m/44'/3'/0'/0/0",
                label: 'Main',
                address: ADDRESS,
            }],
        },
        pendingTxs: { list: async () => [] },
    };
    return { replay, sdkRegistry, chainRegistry, vault };
}

const NATIVE = {
    tick: 'DOGE', quantity: '1250000000', divisibility: 8, pendingQuantity: '25000000',
};

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

async function walletEntry(ctx) {
    const result = await walletBalances({
        vault: ctx.vault,
        walletId: 'w1',
        chainRegistry: ctx.chainRegistry,
        sdkRegistry: ctx.sdkRegistry,
    });
    expect(Object.keys(result)).toEqual([CHAIN_ID]);
    expect(result[CHAIN_ID]).toHaveLength(1);
    return result[CHAIN_ID][0];
}

function addressShape(ctx) {
    return addressBalances({
        sdkRegistry: ctx.sdkRegistry,
        chainRegistry: ctx.chainRegistry,
        chainId: CHAIN_ID,
        address: ADDRESS,
    });
}

describe('wallet balances over the Dogeparty query client', () => {
    it('walletBalances returns the DOGE native row and the token rows', async () => {
        const entry = await walletEntry(setup());
        expect(entry.error).toBeNull();
        expect(entry.balances).toEqual({
            native: NATIVE,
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
    });

    it('addressBalances returns the same shape', async () => {
        const ctx = setup();
        const shape = await addressShape(ctx);
        expect(shape).toEqual((await walletEntry(setup())).balances);
        expect(shape.native).toEqual(NATIVE);
    });

    it('sends no request outside the fixture hosts', async () => {
        const ctx = setup();
        await addressShape(ctx);
        const hostnames = new Set(ctx.replay.requested.map((url) => new URL(url).hostname));
        expect([...hostnames].every((hostname) => [
            'dogeparty.tokenscan.io', 'sochain.com', 'public.tokenscan.io', 'api.dogeparty.net',
        ].includes(hostname))).toBe(true);
        expect([...hostnames].some((hostname) => hostname.endsWith('xchain.io'))).toBe(false);
    });

    it('keeps the native row and marks tokens unavailable when the explorer answers 503', async () => {
        const ctx = setup({ explorerStatus: 503 });
        for (const balances of [(await walletEntry(ctx)).balances, await addressShape(ctx)]) {
            expect(balances.native).toEqual(NATIVE);
            expect(balances.tokens).toEqual([]);
            expect(balances.unavailable).toEqual(['tokens']);
            expect(balances.unavailableReason).toBe('Dogeparty explorer request failed');
        }
    });

    it('reads a quantity without a decimal point as an indivisible count', async () => {
        const ctx = setup({
            balancesRows: [{ asset: 'WHOLE', asset_longname: '', quantity: '12' }],
        });
        const shape = await addressShape(ctx);
        expect(shape.tokens).toEqual([
            { tick: 'WHOLE', quantity: '12', divisibility: 0, displayName: 'WHOLE', imageUrl: null },
        ]);
    });

    it('reads a large divisible quantity exactly', async () => {
        const ctx = setup({
            balancesRows: [{ asset: 'BIG', asset_longname: '', quantity: '90071992547.40993000' }],
        });
        const shape = await addressShape(ctx);
        expect(shape.tokens[0]).toMatchObject({ quantity: '9007199254740993000', divisibility: 8 });
    });

    it('surfaces an error entry only when both reads fail', async () => {
        vi.useFakeTimers();
        try {
            const ctx = setup({ explorerStatus: 503 });
            vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ error: 'down' }, 503)));
            const failing = createPartySdkFactory(LocalXChainSDK)({ network: CHAIN_ID });
            ctx.sdkRegistry = { get: () => failing };

            const entryPromise = walletEntry(ctx);
            await vi.runAllTimersAsync();
            const entry = await entryPromise;
            expect(entry.balances).toBeNull();
            expect(entry.error).toMatch(/request failed/);

            const rejection = expect(addressShape(ctx)).rejects.toThrow(/request failed/);
            await vi.runAllTimersAsync();
            await rejection;
        } finally {
            vi.useRealTimers();
        }
    });
});
