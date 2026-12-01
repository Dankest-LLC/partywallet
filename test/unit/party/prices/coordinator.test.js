// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    _resetPartyPricesForTests,
    fetchPartyMarketChart,
    fetchPartySpotPrices,
    isPartyPriceSourceUrl,
    PARTY_BACKOFF_MIN_MS,
    PARTY_CHART_TTL_MS,
    PARTY_SPOT_TTL_MS,
} from '../../../../packages/party/src/prices/index.js';

function response(body, status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
    };
}

function geckoRows() {
    return {
        bitcoin: { usd: 60000, usd_market_cap: 1_000_000, usd_24h_change: 1 },
        counterparty: { usd: 2.5, usd_market_cap: 200_000, usd_24h_change: -2 },
        dogecoin: { usd: 0.1, usd_market_cap: 500_000, usd_24h_change: 3 },
    };
}

beforeEach(() => _resetPartyPricesForTests());
afterEach(() => vi.restoreAllMocks());

describe('PartyWallet price coordinator', () => {
    it('uses one spot request for BTC, DOGE, and XCP on a Home load', async () => {
        const fetch = vi.fn(async (url) => {
            if (String(url).includes('/simple/price')) return response(geckoRows());
            return response({ prices: [[1, 1], [2, 2]] });
        });

        const native = fetchPartySpotPrices({ fetch, ids: ['bitcoin', 'dogecoin'], now: () => 0 });
        const xcp = fetchPartySpotPrices({ fetch, ids: ['counterparty'], now: () => 0 });
        await Promise.all([native, xcp]);
        await Promise.all([
            fetchPartyMarketChart({ fetch, id: 'bitcoin', now: () => 0 }),
            fetchPartyMarketChart({ fetch, id: 'dogecoin', now: () => 0 }),
        ]);

        const urls = fetch.mock.calls.map(([url]) => String(url));
        const spotUrls = urls.filter((url) => url.includes('/simple/price'));
        expect(spotUrls).toHaveLength(1);
        expect(new URL(spotUrls[0]).searchParams.get('ids'))
            .toBe('bitcoin,counterparty,dogecoin');
        expect(urls.filter((url) => url.includes('/market_chart'))).toHaveLength(2);
        expect(fetch).toHaveBeenCalledTimes(3);
    });

    it('reuses spot and chart caches for their full minimum lifetimes', async () => {
        let time = 1_000;
        const fetch = vi.fn(async (url) => (String(url).includes('/market_chart')
            ? response({ prices: [[1, 60000], [2, 61000]] })
            : response(geckoRows())));

        await fetchPartySpotPrices({ fetch, ids: ['bitcoin'], now: () => time });
        await fetchPartyMarketChart({ fetch, id: 'bitcoin', now: () => time });
        time += PARTY_SPOT_TTL_MS;
        await fetchPartySpotPrices({ fetch, ids: ['bitcoin'], now: () => time });
        time = 1_000 + PARTY_CHART_TTL_MS;
        await fetchPartyMarketChart({ fetch, id: 'bitcoin', now: () => time });

        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('sends nothing during the doubling CoinGecko backoff after a 429', async () => {
        let time = 10_000;
        const fetch = vi.fn(async (url) => (String(url).includes('api.kraken.com')
            ? response({ error: [], result: { 'BTC/USD': { c: ['59000'] } } })
            : response({}, 429)));

        await fetchPartySpotPrices({ fetch, ids: ['bitcoin'], now: () => time });
        expect(fetch).toHaveBeenCalledTimes(2);
        time += PARTY_BACKOFF_MIN_MS - 1;
        const held = await fetchPartySpotPrices({ fetch, ids: ['bitcoin'], now: () => time });

        expect(fetch).toHaveBeenCalledTimes(2);
        expect(held.bitcoin).toMatchObject({ price: 59000, source: 'kraken' });

        time += 2;
        await fetchPartySpotPrices({ fetch, ids: ['bitcoin'], now: () => time });
        expect(fetch).toHaveBeenCalledTimes(4);
        time += PARTY_BACKOFF_MIN_MS + 1;
        await fetchPartySpotPrices({ fetch, ids: ['bitcoin'], now: () => time });
        expect(fetch).toHaveBeenCalledTimes(4);
    });

    it('admits only the exact Kraken fallback endpoint', () => {
        expect(isPartyPriceSourceUrl('https://api.kraken.com/0/public/Ticker?pair=XBTUSD&assetVersion=1')).toBe(true);
        expect(isPartyPriceSourceUrl('https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=60')).toBe(true);
        expect(isPartyPriceSourceUrl('http://api.kraken.com/0/public/Ticker')).toBe(false);
        expect(isPartyPriceSourceUrl('https://api.kraken.com/0/private/Ticker')).toBe(false);
        expect(isPartyPriceSourceUrl('https://api.kraken.com/0/private/OHLC')).toBe(false);
        expect(isPartyPriceSourceUrl('https://api.kraken.com.evil.example/0/public/Ticker')).toBe(false);
    });

    it('falls back to hourly Kraken closes for a seven-day BTC chart', async () => {
        const hour = 60 * 60;
        const candles = Array.from({ length: 10 * 24 + 1 }, (_, index) => [
            index * hour, '1', '3', '1', String(index + 1), '2', '4', 1,
        ]);
        const fetch = vi.fn(async (url) => (String(url).includes('/OHLC')
            ? response({ error: [], result: { XXBTZUSD: candles, last: 1 } })
            : response({}, 429)));
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});

        const chart = await fetchPartyMarketChart({ fetch, id: 'bitcoin', days: 7, now: () => 50_000 });

        expect(chart.points).toHaveLength(7 * 24 + 1);
        expect(chart.points.at(-1)).toEqual([10 * 24 * hour * 1000, 10 * 24 + 1]);
        const fallbackUrl = new URL(String(fetch.mock.calls[1][0]));
        expect(fallbackUrl.pathname).toBe('/0/public/OHLC');
        expect(fallbackUrl.searchParams.get('pair')).toBe('XBTUSD');
        expect(fallbackUrl.searchParams.get('interval')).toBe('60');
        expect(warn).not.toHaveBeenCalled();
        expect(error).not.toHaveBeenCalled();
    });

    it('uses daily Kraken closes for the 365-day DOGE chart', async () => {
        const day = 24 * 60 * 60;
        const candles = Array.from({ length: 400 }, (_, index) => [
            index * day, '1', '3', '1', String((index + 1) / 100), '2', '4', 1,
        ]);
        const fetch = vi.fn(async (url) => (String(url).includes('/OHLC')
            ? response({ error: [], result: { XDGUSD: candles, last: 1 } })
            : response({}, 503)));

        const chart = await fetchPartyMarketChart({ fetch, id: 'dogecoin', days: 365, now: () => 60_000 });

        expect(chart.points).toHaveLength(366);
        const fallbackUrl = new URL(String(fetch.mock.calls[1][0]));
        expect(fallbackUrl.searchParams.get('pair')).toBe('DOGEUSD');
        expect(fallbackUrl.searchParams.get('interval')).toBe('1440');
    });

    it('warns once when both chart sources fail and shares the backoff', async () => {
        const time = 70_000;
        const fetch = vi.fn(async () => response({}, 503));
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});

        await expect(fetchPartyMarketChart({ fetch, id: 'bitcoin', now: () => time }))
            .rejects.toThrow('HTTP 503');
        const callsAfterFailure = fetch.mock.calls.length;
        await expect(fetchPartyMarketChart({ fetch, id: 'bitcoin', now: () => time + 1 }))
            .rejects.toThrow('backing off');
        const spot = await fetchPartySpotPrices({ fetch, ids: ['bitcoin'], now: () => time + 1 });

        expect(spot).toEqual({});
        expect(fetch).toHaveBeenCalledTimes(callsAfterFailure);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(error).not.toHaveBeenCalled();
    });

    it('still tries Kraken OHLC when a spot failure started the shared backoff', async () => {
        const candles = [[0, '1', '3', '1', '2', '2', '4', 1]];
        const fetch = vi.fn(async (url) => {
            const value = String(url);
            if (value.includes('/Ticker')) {
                return response({ error: [], result: { 'BTC/USD': { c: ['59000'] } } });
            }
            if (value.includes('/OHLC')) {
                return response({ error: [], result: { XXBTZUSD: candles, last: 1 } });
            }
            return response({}, 429);
        });

        await fetchPartySpotPrices({ fetch, ids: ['bitcoin'], now: () => 80_000 });
        const chart = await fetchPartyMarketChart({ fetch, id: 'bitcoin', now: () => 80_001 });

        expect(chart.points).toEqual([[0, 2]]);
        expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
            expect.stringContaining('/simple/price'),
            expect.stringContaining('/Ticker'),
            expect.stringContaining('/OHLC'),
        ]);
    });

    it('uses Kraken only for BTC and DOGE when CoinGecko fails', async () => {
        const fetch = vi.fn(async (url) => {
            if (String(url).includes('api.kraken.com')) {
                return response({
                    error: [],
                    result: {
                        'BTC/USD': { c: ['59000'] },
                        'DOGE/USD': { c: ['0.09'] },
                    },
                });
            }
            return response({}, 503);
        });

        const rows = await fetchPartySpotPrices({
            fetch,
            ids: ['bitcoin', 'counterparty', 'dogecoin'],
            now: () => 20_000,
        });

        expect(rows.bitcoin).toMatchObject({ price: 59000, source: 'kraken' });
        expect(rows.dogecoin).toMatchObject({ price: 0.09, source: 'kraken' });
        expect(rows.counterparty).toBeUndefined();
        expect(fetch.mock.calls.filter(([url]) => String(url).includes('api.kraken.com'))).toHaveLength(1);
    });

    it('keeps the last good spot price when both sources later fail', async () => {
        let time = 0;
        let fail = false;
        const fetch = vi.fn(async (url) => {
            if (!fail) return response(geckoRows());
            if (String(url).includes('api.kraken.com')) return response({}, 503);
            return response({}, 429);
        });

        const first = await fetchPartySpotPrices({ fetch, ids: ['bitcoin'], now: () => time });
        time += PARTY_SPOT_TTL_MS + 1;
        fail = true;
        const held = await fetchPartySpotPrices({ fetch, ids: ['bitcoin'], now: () => time });
        const callCount = fetch.mock.calls.length;
        const heldAgain = await fetchPartySpotPrices({ fetch, ids: ['bitcoin'], now: () => time + 1 });

        expect(first.bitcoin.price).toBe(60000);
        expect(held.bitcoin).toMatchObject({ price: 60000, source: 'coingecko', stale: true });
        expect(heldAgain.bitcoin.price).toBe(60000);
        expect(fetch).toHaveBeenCalledTimes(callCount);
    });
});
