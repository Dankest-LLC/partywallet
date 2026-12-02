// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { placeOrderProps } = vi.hoisted(() => ({ placeOrderProps: vi.fn() }));
let messaging;

vi.mock('../../../../packages/core/src/shared/useMessaging.js', () => ({
    useMessaging: () => ({ messaging, shell: 'web' }),
    screenVariantFor: () => 'full',
}));

vi.mock('../../../../packages/core/src/shared/components/PlaceOrderPanel.jsx', () => ({
    PlaceOrderPanel: (props) => {
        placeOrderProps(props);
        return (
            <div data-testid="place-order-panel">
                Protocol order panel
                <div role="radiogroup" aria-label="Order type">
                    <button type="button" role="radio" aria-checked="false">Swap</button>
                    <button type="button" role="radio" aria-checked="true">Limit</button>
                    <button type="button" role="radio" aria-checked="false">Market</button>
                </div>
            </div>
        );
    },
}));

vi.mock('../../../../packages/core/src/shared/components/OrderbookPanel.jsx', () => ({
    OrderbookPanel: ({ onPickPrice }) => (
        <button type="button" onClick={() => onPickPrice('1.25', 'ask')}>Book price</button>
    ),
}));

vi.mock('../../../../packages/core/src/shared/components/RecentTradesPanel.jsx', () => ({
    RecentTradesPanel: () => <div>Recent trades panel</div>,
}));

vi.mock('../../../../packages/core/src/shared/components/OpenOrdersPanel.jsx', () => ({
    OpenOrdersPanel: () => <div>Open orders panel</div>,
}));

import { MarketTrade } from '../../../../packages/core/src/shared/routes/MarketTrade.jsx';
import { MarketView } from '../../../../packages/core/src/shared/routes/MarketView.jsx';

beforeEach(() => {
    placeOrderProps.mockClear();
    messaging = {
        getSettings: vi.fn(async () => ({ language: 'en' })),
        getMarket: vi.fn(async () => ({ tick1: 'CARD', tick2: 'XDP' })),
        getMarketHistory: vi.fn(async () => ({ data: [] })),
        getOrderbook: vi.fn(async () => ({ bids: [], asks: [] })),
    };
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe('PartyWallet market trade', () => {
    it('keeps the protocol order form out of swap mode', async () => {
        render(
            <MarketTrade
                walletId="party-market-wallet"
                chainId="dogecoin-mainnet"
                tick1="CARD"
                tick2="XDP"
                side="sell"
                mode="swap"
                price="1.25"
                pick={3}
                onBack={() => {}}
            />,
        );

        expect(screen.getByTestId('place-order-panel')).toHaveTextContent('Protocol order panel');
        expect(screen.queryByRole('radio', { name: 'Swap' })).toBeNull();
        expect(screen.getByText('Swap').closest('button')).toBeDisabled();
        expect(screen.getByRole('radio', { name: 'Limit' })).toBeInTheDocument();
        expect(screen.getByRole('radio', { name: 'Market' })).toBeInTheDocument();
        expect(placeOrderProps).toHaveBeenCalled();
        await waitFor(() => expect(messaging.getOrderbook).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(messaging.getMarketHistory).toHaveBeenCalledTimes(1));
        expect(placeOrderProps.mock.lastCall[0]).toMatchObject({
            walletId: 'party-market-wallet',
            chainId: 'dogecoin-mainnet',
            tick1: 'CARD',
            tick2: 'XDP',
            layout: 'trade',
            view: 'market',
            side: 'sell',
            prefillPrice: '1.25',
            prefillPick: 3,
        });
        expect(placeOrderProps.mock.lastCall[0].onViewChange).toEqual(expect.any(Function));
        placeOrderProps.mock.lastCall[0].onViewChange('swap');
        expect(placeOrderProps.mock.lastCall[0].view).toBe('market');
    });

    it('opens Buy, Sell, and a book price as limit-order trade requests', async () => {
        const onTrade = vi.fn();
        render(
            <MarketView
                walletId="party-market-wallet"
                chainId="dogecoin-mainnet"
                tick1="CARD"
                tick2="XDP"
                onBack={() => {}}
                onTrade={onTrade}
            />,
        );

        fireEvent.click(await screen.findByRole('button', { name: 'Buy' }));
        expect(onTrade).toHaveBeenLastCalledWith({ side: 'buy', mode: 'market' });

        fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
        expect(onTrade).toHaveBeenLastCalledWith({ side: 'sell', mode: 'market' });

        fireEvent.click(screen.getByRole('button', { name: 'Book price' }));
        expect(onTrade).toHaveBeenLastCalledWith({
            side: 'buy',
            mode: 'market',
            price: '1.25',
            pick: 1,
        });

        await waitFor(() => expect(messaging.getMarketHistory).toHaveBeenCalledTimes(1));
        expect(messaging.getMarket).not.toHaveBeenCalled();
    });
});
