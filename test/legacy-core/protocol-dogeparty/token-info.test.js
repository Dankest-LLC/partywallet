// Copyright © 2025–2026 Dankest, LLC
// Part of PartyWallet by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of PartyWallet. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

// Asset details for Dogeparty assets: tokenInfoFor reads the explorer row
// through a real DogepartyQueryClient replaying recorded responses, and
// resolves rather than throws when the lookup misses or the SDK has no
// asset reader at all.

import { describe, it, expect, vi } from 'vitest';
import { DogepartyQueryClient } from '../../../packages/protocol-dogeparty/src/query';
import { tokenInfoFor } from '../../../packages/core/src/flows/tokenInfo.js';
import replay from '../../fixtures/dogeparty/query/replay.json';

const EXPLORER = 'https://dogeparty.tokenscan.io';
const NODE = 'https://node.example/rpc';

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
    return registryOver(new DogepartyQueryClient({
        nodeUrls: [NODE],
        explorerUrls: [EXPLORER],
        nativeBalanceSources: [{ id: 'blockcypher', baseUrl: 'https://blockcypher.example' }],
        fetch: replayFetch(),
    }));
}

describe('tokenInfoFor on a Dogeparty chain', () => {
    it('adapts the explorer row into token info', async () => {
        const info = await tokenInfoFor({
            sdkRegistry: dogepartyRegistry(),
            chainId: 'dogecoin-mainnet',
            tick: 'PWFIXTURE',
            metadataFetchEnabled: false,
        });
        expect(info.canonicalTick).toBe('PWFIXTURE');
        expect(info.creator).toBe('DJ7zB7DxuQhQw32LtMyN5Lx5B3GFPZmZzA');
        expect(info.description).toBe('PartyWallet Dogeparty fixture');
        expect(info.divisibility).toBe(8);
        expect(info.imageUrl).toBe('https://dogeparty.tokenscan.io/icon/PWFIXTURE.png');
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
        const sdk = { getAssetInfo: vi.fn().mockRejectedValue(new Error('offline')) };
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
            getAssetInfo: vi.fn().mockResolvedValue({
                asset: 'LOCKED', description: 'd', divisible: false, issuer: 'DX', supply: '42', locked: true,
            }),
        };
        const info = await tokenInfoFor({
            sdkRegistry: registryOver(sdk),
            chainId: 'dogecoin-testnet',
            tick: 'LOCKED',
            metadataFetchEnabled: false,
        });
        expect(sdk.getAssetInfo).toHaveBeenCalledWith({ asset: 'LOCKED' });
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
        const sdk = { getAssetInfo: vi.fn() };
        const info = await tokenInfoFor({
            sdkRegistry: registryOver(sdk),
            chainId: 'bitcoin-regtest',
            tick: 'NOSUCH',
            metadataFetchEnabled: false,
        });
        expect(sdk.getAssetInfo).toHaveBeenCalledWith({ asset: 'NOSUCH' });
        expect(info.creator).toBeNull();
    });

    it('adapts a Counterparty chain row without the Dogeparty adapter', async () => {
        const sdk = {
            getAssetInfo: vi.fn().mockResolvedValue({
                asset: 'CPASSET',
                description: 'd',
                divisible: true,
                owner: 'bcrt1qowner',
                supply: '7',
                iconUrl: 'https://dogeparty.tokenscan.io/icon/CPASSET.png',
            }),
        };
        const info = await tokenInfoFor({
            sdkRegistry: registryOver(sdk),
            chainId: 'bitcoin-regtest',
            tick: 'CPASSET',
            metadataFetchEnabled: false,
        });
        expect(sdk.getAssetInfo).toHaveBeenCalledWith({ asset: 'CPASSET' });
        expect(info.creator).toBe('bcrt1qowner');
        expect(info.divisibility).toBe(8);
        expect(info.totalSupply).toBe('7');
        expect(info.imageUrl).toBeNull();
    });
});
