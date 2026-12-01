// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { createPartyMarketMethods } from '../../../../packages/party/src/sdk/markets.js';

let messaging;

vi.mock('../../../../packages/core/src/shared/useMessaging.js', () => ({
    useMessaging: () => ({ messaging, shell: 'web' }),
    screenVariantFor: () => 'full',
}));

import { MarketView } from '../../../../packages/core/src/shared/routes/MarketView.jsx';
import { OrderDetail } from '../../../../packages/core/src/shared/routes/OrderDetail.jsx';
import { OpenOrdersPanel } from '../../../../packages/core/src/shared/components/OpenOrdersPanel.jsx';

const MATCH_ID = `${'12'.repeat(32)}_${'34'.repeat(32)}`;

function marketMethods() {
    const order = {
        tx_index: 77,
        tx_hash: 'ab'.repeat(32),
        source: 'bc1qpartywalletmarketowner',
        give_asset: 'CARD',
        give_asset_info: { divisible: false },
        give_quantity: 2,
        give_remaining: 2,
        get_asset: 'XCP',
        get_asset_info: { divisible: true },
        get_quantity: 300_000_000,
        get_remaining: 300_000_000,
        status: 'open',
    };
    const match = {
        id: MATCH_ID,
        tx0_hash: '12'.repeat(32),
        tx1_hash: '34'.repeat(32),
        forward_asset: 'CARD',
        forward_asset_info: { divisible: false },
        forward_quantity: 2,
        backward_asset: 'XCP',
        backward_asset_info: { divisible: true },
        backward_quantity: 300_000_000,
        block_time: Math.floor(Date.now() / 1000) - 60,
        status: 'completed',
    };
    return createPartyMarketMethods({
        getOrders: vi.fn(async () => ({ result: [order], result_count: 1 })),
        getOrderMatches: vi.fn(async () => ({ result: [match], result_count: 1 })),
    }, {
        protocol: 'counterparty',
        nativeAsset: 'BTC',
        protocolAsset: 'XCP',
    });
}

beforeEach(() => {
    const markets = marketMethods();
    messaging = {
        getSettings: vi.fn(async () => ({ language: 'en' })),
        getMarket: vi.fn(({ tick1, tick2 }) => markets.getMarket(tick1, tick2)),
        getMarketHistory: vi.fn(({ tick1, tick2, address }) => markets.getMarketHistory(tick1, tick2, address)),
        getOrderbook: vi.fn(({ tick1, tick2 }) => markets.getOrderbook(tick1, tick2)),
    };
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe('PartyWallet MarketView', () => {
    it('renders a protocol-backed pair, book, and recent match without an error', async () => {
        render(
            <MarketView
                walletId="party-market-wallet"
                chainId="bitcoin-mainnet"
                tick1="CARD"
                tick2="XCP"
                onBack={() => {}}
            />,
        );

        expect(await screen.findByText('CARD / XCP')).toBeInTheDocument();
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
        expect(await screen.findByRole('region', { name: 'Order book' })).toHaveTextContent('1.5');

        fireEvent.click(screen.getByRole('tab', { name: 'Trades' }));

        const trades = await screen.findByRole('table', { name: 'Recent trades' });
        expect(trades).toHaveTextContent('1.5');
        expect(trades).toHaveTextContent('2');
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('leaves Edit out of an owned open order while the edit route stays hidden', async () => {
        const owner = 'bc1qpartywalletmarketowner';
        messaging = {
            getSettings: vi.fn(async () => ({})),
            getAddressesByChain: vi.fn(async () => ({
                'bitcoin-mainnet': [{ address: owner }],
            })),
            getOrderDetail: vi.fn(async () => ({
                action_index: '77',
                tx_hash: 'ab'.repeat(32),
                source: owner,
                give_tick: 'CARD',
                give_amount: '2',
                get_tick: 'XCP',
                get_amount: '3',
                status: 'valid',
                current_status: 'open',
                state: { status: 'open', give_remaining: '2' },
            })),
            getOrderCancelsForAddress: vi.fn(async () => ({ data: [] })),
        };

        render(
            <OrderDetail
                walletId="party-market-wallet"
                chainId="bitcoin-mainnet"
                actionIndex="77"
                onBack={() => {}}
            />,
        );

        expect(await screen.findByRole('button', { name: /^Cancel order/ })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Edit order/ })).toBeNull();
    });

    it('shows a matched order awaiting payment in the market My Orders list', async () => {
        const owner = 'bc1qpartywalletmarketowner';
        const orderHash = 'ab'.repeat(32);
        const markets = createPartyMarketMethods({
            getOrders: vi.fn(async () => ({ result: [{
                tx_index: 77,
                tx_hash: orderHash,
                source: owner,
                give_asset: 'CARD',
                give_asset_info: { divisible: false },
                give_quantity: 2,
                give_remaining: 0,
                get_asset: 'XCP',
                get_asset_info: { divisible: true },
                get_quantity: 300_000_000,
                get_remaining: 0,
                expire_index: 1_234,
                status: 'filled',
            }], result_count: 1 })),
            getOrderMatches: vi.fn(async ({ status }) => status === 'pending' ? ({ result: [{
                tx0_hash: orderHash,
                tx1_hash: '34'.repeat(32),
                status: 'pending',
            }], result_count: 1 }) : ({ result: [], result_count: 0 })),
        }, {
            protocol: 'counterparty',
            nativeAsset: 'BTC',
            protocolAsset: 'XCP',
        });
        messaging = {
            getAddressesByChain: vi.fn(async () => ({
                'bitcoin-mainnet': [{ id: 'owner', address: owner }],
            })),
            getMarketOrders: vi.fn(({ tick1, tick2, address }) => (
                markets.getMarketOrders(tick1, tick2, address)
            )),
            getMarketHistory: vi.fn(async () => ({ data: [] })),
        };

        render(
            <OpenOrdersPanel
                walletId="party-market-wallet"
                chainId="bitcoin-mainnet"
                tick1="CARD"
                tick2="XCP"
                status="all"
            />,
        );

        expect(await screen.findByText(/^open$/i)).toBeInTheDocument();
        expect(screen.getByText('1.5')).toBeInTheDocument();
        expect(screen.getByText('2')).toBeInTheDocument();
        expect(screen.queryByText('No orders on this market yet.')).toBeNull();
    });
});
