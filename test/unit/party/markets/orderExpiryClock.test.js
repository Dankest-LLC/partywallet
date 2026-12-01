// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it, vi } from 'vitest';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';
import { marketExpirationOf, readMarketExpiryClock } from '../../../../packages/core/src/flows/marketExpiry.js';

class LocalXChainSDK {
    constructor(options) {
        this.options = options;
        this.wallet = {};
        this.auth = {};
    }
}

function jsonResponse(body) {
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
}

describe('PartyWallet order expiry clock', () => {
    it('reads the Counterparty tip as the clock order expiry blocks are compared with', async () => {
        vi.stubGlobal('fetch', vi.fn(async (url) => (String(url).includes('/api/network')
            ? new Response('unavailable', { status: 503 })
            : jsonResponse({ result: { counterparty_height: 978316, backend_height: 978316, network: 'mainnet' } }))));
        try {
            const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'bitcoin-mainnet' });
            const clock = await readMarketExpiryClock(sdk, { fresh: true });
            expect(clock).toEqual({ blockTime: 978316, indexedHeight: 978316, chainHeight: 978316, stale: false });
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('reads the explorer network height when an explorer answers', async () => {
        vi.stubGlobal('fetch', vi.fn(async (url) => (String(url).includes('/api/network')
            ? jsonResponse({ network_info: { mainnet: { block_height: 978316 }, testnet: { block_height: 3192112 } } })
            : jsonResponse({ result: {} }))));
        try {
            const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'bitcoin-mainnet' });
            const clock = await readMarketExpiryClock(sdk, { fresh: true });
            expect(clock.blockTime).toBe(978316);
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('reports a syncing indexer as stale instead of a usable clock', async () => {
        vi.stubGlobal('fetch', vi.fn(async (url) => (String(url).includes('/api/network')
            ? new Response('unavailable', { status: 503 })
            : jsonResponse({ result: { counterparty_height: 978300, backend_height: 978316, network: 'mainnet' } }))));
        try {
            const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'bitcoin-mainnet' });
            const clock = await readMarketExpiryClock(sdk, { fresh: true });
            expect(clock.stale).toBe(true);
            expect(clock.blockTime).toBeNull();
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('gives an order its absolute expiry block, not the relative block count', () => {
        expect(marketExpirationOf({ expiration: 8064, state: { expiration: 986380 } })).toBe(986380);
    });
});
