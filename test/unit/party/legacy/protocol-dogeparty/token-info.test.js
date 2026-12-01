// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Asset details for Dogeparty assets: tokenInfoFor reads the explorer row
// through a real DogepartyQueryClient replaying recorded responses, and
// resolves rather than throws when the lookup misses or the SDK has no
// asset reader at all.

import { afterEach, describe, it, expect, vi } from 'vitest';
import { tokenInfoFor } from '../../../../../packages/core/src/flows/tokenInfo.js';
import { createPartySdkFactory } from '../../../../../packages/party/src/sdk/createPartySdkFactory.js';
import replay from '../../../../fixtures/dogeparty/query/replay.json';

const EXPLORER = 'https://dogeparty.tokenscan.io';
class LocalXChainSDK {
    constructor() {
        this.wallet = {};
        this.auth = {};
    }
}

function replayFetch() {
    return vi.fn(async (input) => {
        const url = new URL(typeof input === 'string' ? input : input.url);
        const exchange = replay.exchanges.find((e) => e.method === 'GET' && e.path === url.pathname);
        if (!exchange) return new Response('{}', { status: 404 });
        return new Response(JSON.stringify(exchange.response), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        });
    });
}

function registryOver(sdk) {
    return { get: () => sdk };
}

function dogepartyRegistry() {
    vi.stubGlobal('fetch', replayFetch());
    return registryOver(createPartySdkFactory(LocalXChainSDK)({ network: 'dogecoin-mainnet' }));
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('tokenInfoFor on a Dogeparty chain', () => {
    it('adapts the explorer row into token info', async () => {
        const info = await tokenInfoFor({
            sdkRegistry: dogepartyRegistry(),
            chainId: 'dogecoin-mainnet',
            tick: 'PWFIXTURE',
            metadataFetchEnabled: false,
        });
        expect(info.canonicalTick).toBe('PWFIXTURE.TEST');
        expect(info.creator).toBe('DJ7zB7DxuQhQw32LtMyN5Lx5B3GFPZmZzA');
        expect(info.description).toBe('PartyWallet Dogeparty fixture');
        expect(info.divisibility).toBe(8);
        expect(info.imageUrl).toBeNull();
    });

    it('resolves without throwing when the explorer answers HTTP 404', async () => {
        const info = await tokenInfoFor({
            sdkRegistry: dogepartyRegistry(),
            chainId: 'dogecoin-mainnet',
            tick: 'NOSUCHASSET',
            metadataFetchEnabled: false,
        });
        expect(info.tick).toBe('NOSUCHASSET');
        expect(info.creator).toBeNull();
        expect(info.imageUrl).toBeNull();
    });

    it('resolves without throwing when the lookup rejects', async () => {
        const sdk = { getToken: vi.fn().mockRejectedValue(new Error('offline')) };
        const info = await tokenInfoFor({
            sdkRegistry: registryOver(sdk),
            chainId: 'dogecoin-mainnet',
            tick: 'PWFIXTURE',
            metadataFetchEnabled: false,
        });
        expect(info.tick).toBe('PWFIXTURE');
        expect(info.creator).toBeNull();
    });

    it('maps locked and supply from the explorer row', async () => {
        const sdk = {
            getToken: vi.fn().mockResolvedValue({
                info: { tick: 'LOCKED', description: 'd', owner: 'DX' },
                supply: { current: '42', max: '42' },
                locks: { mint: true },
                divisibility: 0,
            }),
        };
        const info = await tokenInfoFor({
            sdkRegistry: registryOver(sdk),
            chainId: 'dogecoin-testnet',
            tick: 'LOCKED',
            metadataFetchEnabled: false,
        });
        expect(sdk.getToken).toHaveBeenCalledWith('LOCKED');
        expect(info.totalSupply).toBe('42');
        expect(info.locked).toBe(true);
        expect(info.divisibility).toBe(0);
    });
});

describe('tokenInfoFor without a token reader', () => {
    it('resolves without throwing on bitcoin-regtest', async () => {
        const info = await tokenInfoFor({
            sdkRegistry: registryOver({}),
            chainId: 'bitcoin-regtest',
            tick: 'XCP',
            metadataFetchEnabled: false,
        });
        expect(info.chainId).toBe('bitcoin-regtest');
        expect(info.tick).toBe('XCP');
    });

    it('resolves a missing asset to an empty record on a Counterparty chain', async () => {
        const sdk = { getToken: vi.fn() };
        const info = await tokenInfoFor({
            sdkRegistry: registryOver(sdk),
            chainId: 'bitcoin-regtest',
            tick: 'NOSUCH',
            metadataFetchEnabled: false,
        });
        expect(sdk.getToken).toHaveBeenCalledWith('NOSUCH');
        expect(info.creator).toBeNull();
    });

    it('adapts a Counterparty chain row without the Dogeparty adapter', async () => {
        const sdk = {
            getToken: vi.fn().mockResolvedValue({
                info: { tick: 'CPASSET', description: 'd', owner: 'bcrt1qowner' },
                supply: { current: '7', max: '7' },
                locks: {},
                divisibility: 8,
                iconUrl: 'https://dogeparty.tokenscan.io/icon/CPASSET.png',
            }),
        };
        const info = await tokenInfoFor({
            sdkRegistry: registryOver(sdk),
            chainId: 'bitcoin-regtest',
            tick: 'CPASSET',
            metadataFetchEnabled: false,
        });
        expect(sdk.getToken).toHaveBeenCalledWith('CPASSET');
        expect(info.creator).toBe('bcrt1qowner');
        expect(info.divisibility).toBe(8);
        expect(info.totalSupply).toBe('7');
        expect(info.imageUrl).toBeNull();
    });
});
