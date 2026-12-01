// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';

class LocalSdk {
    constructor(options) {
        this.options = options;
        this.wallet = {};
        this.auth = {};
    }
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('order asset lookup protocol', () => {
    it('treats a missing Counterparty asset as an empty search result', async () => {
        const requests = [];
        vi.stubGlobal('fetch', vi.fn(async (input) => {
            requests.push(String(input));
            return Response.json({ error: 'asset not found' }, { status: 404 });
        }));
        const factory = createPartySdkFactory(LocalSdk);
        const sdk = factory({
            network: 'bitcoin-regtest',
            explorerUrl: 'https://counterparty.example/',
        });

        await expect(sdk.getTokens('PWXDPSVN', 'token')).resolves.toEqual({
            data: [],
            total: 0,
        });
        expect(requests).toHaveLength(1);
        expect(requests[0]).toContain('/v2/assets/PWXDPSVN');
    });

    it('reads a Dogecoin order asset from Dogeparty and never Counterparty', async () => {
        const requests = [];
        vi.stubGlobal('fetch', vi.fn(async (input, init) => {
            requests.push({ url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null });
            return Response.json({
                jsonrpc: '2.0',
                id: requests.length,
                result: [{ asset: 'PWXDPSVN', divisible: true, supply: 100_000_000 }],
            });
        }));
        const factory = createPartySdkFactory(LocalSdk);
        const sdk = factory({
            network: 'dogecoin-regtest',
            explorerUrl: 'https://dogeparty.example/rpc/',
        });

        await expect(sdk.getTokens('PWXDPSVN', 'token')).resolves.toMatchObject({
            data: [{ tick: 'PWXDPSVN', divisibility: 8 }],
            total: 1,
        });
        expect(requests).toHaveLength(1);
        expect(requests[0].url).toBe('https://dogeparty.example/rpc/');
        expect(requests[0].body).toMatchObject({
            method: 'get_asset_info',
            params: { assets: ['PWXDPSVN'] },
        });
        expect(requests.some(({ url }) => url.includes('/v2/assets/'))).toBe(false);
    });
});
