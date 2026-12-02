// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { clearDemoWalletId, markDemoWallet } from '../../../../packages/core/src/flows/demoMode.js';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { MarketsList } from '../../../../packages/core/src/shared/routes/MarketsList.jsx';
import { MarketView } from '../../../../packages/core/src/shared/routes/MarketView.jsx';
import { applyPartyDemoMessaging, partyDemoMarkets } from '../../../../packages/party/src/demo/index.js';
import { sampleMatchesFor } from '../../../../packages/core/src/market/sampleMarketData.js';

const WALLET = 'party-demo-exchange-wallet';
const MARKET_READS = ['getMarkets', 'getMarket', 'getMarketHistory', 'getOrderbook', 'getMarketOrders'];

function liveMessaging() {
    const protocolReads = [];
    const messaging = {
        getSettings: vi.fn(async () => ({ activeNetwork: 'mainnet', walletMode: 'full' })),
        listWatchlistForWallet: vi.fn(async () => []),
        getAddressesByChain: vi.fn(async () => ({})),
    };
    for (const name of MARKET_READS) {
        messaging[name] = vi.fn(async () => {
            protocolReads.push(name);
            return { data: [] };
        });
    }
    return { messaging, protocolReads };
}

afterEach(() => {
    cleanup();
    clearDemoWalletId();
    vi.unstubAllGlobals();
});

describe('PartyWallet demo Exchange', () => {
    it.each([
        ['bitcoin-mainnet', 'XCP', ['BTC', 'PEPECASH', 'RUSTBITS']],
        ['dogecoin-mainnet', 'XDP', ['DOGE', 'DOGEPEPE']],
    ])('lists %s %s pairs from the demo tokens without protocol reads', async (chainId, tick, ticks) => {
        markDemoWallet(WALLET);
        vi.stubGlobal('fetch', vi.fn());
        const { messaging, protocolReads } = liveMessaging();
        render(
            <MessagingProvider shell="web" messaging={messaging}>
                <MarketsList
                    walletId={WALLET}
                    selectedAsset={{ chainId, tick, kind: 'token' }}
                    onChangeAsset={() => {}}
                    onOpenMarket={() => {}}
                />
            </MessagingProvider>,
        );

        await waitFor(() => {
            const rows = [...document.querySelectorAll('[data-market-result="true"]')];
            expect(rows.length, document.body.textContent).toBe(partyDemoMarkets(chainId, tick).length);
            const text = rows.map((row) => row.textContent).join(' ');
            for (const expected of ticks) expect(text).toContain(expected);
        });
        expect(screen.queryByText(/Could not load markets/)).toBeNull();
        expect(protocolReads).toEqual([]);
        expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    it('opens a demo pair in the market view without protocol reads', async () => {
        markDemoWallet(WALLET);
        vi.stubGlobal('fetch', vi.fn());
        const { messaging, protocolReads } = liveMessaging();
        render(
            <MessagingProvider shell="web" messaging={messaging}>
                <MarketView walletId={WALLET} chainId="dogecoin-mainnet" tick1="DOGEPEPE" tick2="XDP" onBack={() => {}} />
            </MessagingProvider>,
        );

        expect(await screen.findAllByText(/DOGEPEPE/)).not.toHaveLength(0);
        await new Promise((resolve) => setTimeout(resolve, 300));
        expect(protocolReads).toEqual([]);
        expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    it('answers every market read locally so the market view shows its demo samples', async () => {
        const { messaging, protocolReads } = liveMessaging();
        const demo = applyPartyDemoMessaging(messaging);

        await expect(demo.getMarkets({ chainId: 'dogecoin-mainnet', tick: 'DOGE' })).resolves.toEqual({
            data: partyDemoMarkets('dogecoin-mainnet', 'DOGE'),
        });
        await expect(demo.getMarket({ chainId: 'bitcoin-mainnet', tick1: 'XCP', tick2: 'BTC' }))
            .resolves.toMatchObject({ tick1: 'XCP', tick2: 'BTC', depth: 22 });
        await expect(demo.getMarketHistory({ chainId: 'bitcoin-mainnet', tick1: 'XCP', tick2: 'BTC' }))
            .resolves.toEqual({ data: [] });
        await expect(demo.getOrderbook({ chainId: 'bitcoin-mainnet', tick1: 'XCP', tick2: 'BTC' }))
            .resolves.toEqual({ bids: [], asks: [] });
        const orders = await demo.getMarketOrders({
            chainId: 'bitcoin-mainnet', tick1: 'PEPECASH', tick2: 'XCP', address: 'bc1qpartydemo',
        });
        expect(orders.data).toEqual([expect.objectContaining({
            give_tick: 'PEPECASH', get_tick: 'XCP', type: 'sell', price: '0.01', amount: '500',
        })]);
        expect(protocolReads).toEqual([]);
    });

    it('pairs only the fork demo tokens, each with a price, change and depth', () => {
        const held = {
            bitcoin: ['BTC', 'XCP', 'PEPECASH', 'RUSTBITS', 'RAREPEPE'],
            dogecoin: ['DOGE', 'XDP', 'DOGEPEPE', 'DOGECARD'],
        };
        for (const chainId of ['bitcoin-mainnet', 'dogecoin-mainnet']) {
            const rows = partyDemoMarkets(chainId);
            expect(rows.length).toBeGreaterThan(0);
            for (const row of rows) {
                expect(held[chainId.split('-')[0]]).toEqual(expect.arrayContaining([row.tick1, row.tick2]));
                expect(Number(row.last_price)).toBeGreaterThan(0);
                expect(Number.isFinite(Number(row.change_24h))).toBe(true);
                expect(row.depth).toBeGreaterThan(0);
            }
        }
        expect(partyDemoMarkets('litecoin-mainnet')).toEqual([]);
    });

    it('prices each demo row from the sample trades its market view draws', () => {
        for (const row of [...partyDemoMarkets('bitcoin-mainnet'), ...partyDemoMarkets('dogecoin-mainnet')]) {
            const newest = sampleMatchesFor(row.tick1, row.tick2)
                .reduce((a, b) => (b.timestamp > a.timestamp ? b : a));
            const sellsBase = newest.give_tick === row.tick1;
            const price = Number(sellsBase ? newest.get_amount : newest.give_amount)
                / Number(sellsBase ? newest.give_amount : newest.get_amount);
            expect(Math.abs(Number(row.last_price) - price) / price, `${row.name}`).toBeLessThan(1e-3);
        }
    });
});
