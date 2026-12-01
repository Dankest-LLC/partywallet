// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    _resetPriceLookupForTests,
    configureFiatRateSource,
    isFiatRateSourceUrl,
    refreshFiatRates,
} from '../../../../packages/core/src/flows/priceLookup.js';
import { createDesktopMessageHost } from '../../../../packages/desktop/main/messageHost.js';
import { createBackgroundHost } from '../../../../packages/extension/src/background/createBackgroundHost.js';
import { chainRegistry, memCollection } from '../../background/_addressesByChainFixture.js';

const COINGECKO = 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin%2Cdogecoin&vs_currencies=usd';
const KRAKEN_TICKER = 'https://api.kraken.com/0/public/Ticker?pair=XBTUSD%2CDOGEUSD&assetVersion=1';
const KRAKEN_OHLC = 'https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=60';

function makeVault(priceDataEnabled) {
    return {
        wallets: memCollection(),
        accounts: memCollection(),
        addresses: memCollection(),
        settings: {
            async get() {
                return {
                    schemaVersion: 1,
                    activeNetwork: 'mainnet',
                    privacy: { priceDataEnabled },
                };
            },
            async put() {},
        },
    };
}

function hostDeps(priceDataEnabled) {
    return {
        vault: makeVault(priceDataEnabled),
        chainRegistry,
        sdkRegistry: { get: () => ({}) },
        signerPool: { get: () => null, has: () => false },
        broadcastQueueStorage: null,
        signThrottleStorage: null,
        logConsoleStorage: null,
    };
}

function shellHost(shell, priceDataEnabled) {
    const deps = hostDeps(priceDataEnabled);
    return shell === 'desktop'
        ? createDesktopMessageHost(deps)
        : createBackgroundHost(deps);
}

beforeEach(() => {
    _resetPriceLookupForTests();
});

afterEach(() => {
    _resetPriceLookupForTests();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('PartyWallet price privacy', () => {
    it.each(['web', 'mobile'])(
        '%s direct price path sends no CoinGecko or Kraken request when disabled',
        async () => {
            const fetch = vi.fn();
            configureFiatRateSource({ fetch, explorerUrlByCoin: {} });

            await refreshFiatRates({
                chainCoins: ['bitcoin', 'dogecoin'],
                allowCoingeckoFallback: false,
                force: true,
            });

            expect(fetch).not.toHaveBeenCalled();
        },
    );

    it.each(['extension', 'desktop'])(
        '%s forwarding path sends no CoinGecko or Kraken request when disabled',
        async (shell) => {
            const fetch = vi.fn();
            vi.stubGlobal('fetch', fetch);
            const host = shellHost(shell, false);

            for (const url of [COINGECKO, KRAKEN_TICKER, KRAKEN_OHLC]) {
                const response = await host.handle({ type: 'prices.fiatFetch', request: { url } });
                expect(response.ok, JSON.stringify(response)).toBe(true);
                expect(response.result).toMatchObject({
                    ok: false,
                    status: 0,
                    error: 'price data disabled',
                });
            }
            expect(fetch).not.toHaveBeenCalled();
        },
    );

    it('admits the two Kraken public URL shapes and nothing broader', () => {
        expect(isFiatRateSourceUrl(KRAKEN_TICKER)).toBe(true);
        expect(isFiatRateSourceUrl(KRAKEN_OHLC)).toBe(true);

        for (const url of [
            'http://api.kraken.com/0/public/Ticker?pair=XBTUSD',
            'https://api.kraken.com/0/private/Ticker?pair=XBTUSD',
            'https://api.kraken.com/0/public/Ticker/extra?pair=XBTUSD',
            'https://api.kraken.com/0/public/Depth?pair=XBTUSD',
            'https://api.kraken.com/0/public/Ticker?pair=XBTUSD',
            'https://api.kraken.com/0/public/Ticker?pair=ETHUSD&assetVersion=1',
            'https://api.kraken.com/0/public/Ticker?pair=DOGEUSD%2CXBTUSD&assetVersion=1',
            'https://api.kraken.com/0/public/Ticker?pair=XBTUSD&assetVersion=1&extra=true',
            'https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=5',
            'https://api.kraken.com/0/public/OHLC?pair=XBTUSD%2CDOGEUSD&interval=60',
            'https://api.kraken.com.evil.example/0/public/Ticker?pair=XBTUSD',
            'https://user:password@api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=60',
            'https://api.kraken.com:8443/0/public/OHLC?pair=XBTUSD&interval=60',
        ]) {
            expect([url, isFiatRateSourceUrl(url)]).toEqual([url, false]);
        }
    });

    it.each(['extension', 'desktop'])(
        '%s forwarding path fetches both admitted Kraken URL shapes when enabled',
        async (shell) => {
            const fetch = vi.fn(async () => ({
                ok: true,
                status: 200,
                json: async () => ({ error: [], result: {} }),
            }));
            vi.stubGlobal('fetch', fetch);
            const host = shellHost(shell, true);

            for (const url of [KRAKEN_TICKER, KRAKEN_OHLC]) {
                const response = await host.handle({ type: 'prices.fiatFetch', request: { url } });
                expect(response.ok, JSON.stringify(response)).toBe(true);
                expect(response.result).toMatchObject({ ok: true, status: 200 });
            }
            expect(fetch.mock.calls.map(([url]) => url)).toEqual([KRAKEN_TICKER, KRAKEN_OHLC]);
        },
    );
});
