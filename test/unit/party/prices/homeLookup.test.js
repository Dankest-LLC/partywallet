// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    _resetPriceLookupForTests,
    configureFiatRateSource,
    getFiatRate,
    getTokenFiatRate,
    refreshFiatRates,
    refreshTokenFiatRates,
} from '../../../../packages/core/src/flows/priceLookup.js';

function response(body) {
    return { ok: true, status: 200, json: async () => body };
}

beforeEach(() => _resetPriceLookupForTests());
afterEach(() => _resetPriceLookupForTests());

describe('PartyWallet Home price lookup', () => {
    it('shares one CoinGecko spot batch across native rows and XCP', async () => {
        const fetch = vi.fn(async () => response({
            bitcoin: { usd: 60000 },
            counterparty: { usd: 2.5 },
            dogecoin: { usd: 0.1 },
        }));
        configureFiatRateSource({ fetch, now: () => 1_000 });

        await Promise.all([
            refreshFiatRates({ chainCoins: ['bitcoin', 'dogecoin'] }),
            refreshTokenFiatRates({
                tokens: [{ chainCoin: 'bitcoin', tick: 'XCP', nativeTicker: 'BTC' }],
            }),
        ]);

        expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
            expect.stringContaining('/simple/price'),
        ]);
        const url = new URL(fetch.mock.calls[0][0]);
        expect(url.searchParams.get('ids')).toBe('bitcoin,counterparty,dogecoin');
        expect(getFiatRate({ chainCoin: 'bitcoin' })).toMatchObject({ rate: 60000, source: 'coingecko' });
        expect(getFiatRate({ chainCoin: 'dogecoin' })).toMatchObject({ rate: 0.1, source: 'coingecko' });
        expect(getTokenFiatRate({ chainCoin: 'bitcoin', tick: 'XCP' }))
            .toMatchObject({ rate: 2.5, source: 'coingecko' });
    });
});
