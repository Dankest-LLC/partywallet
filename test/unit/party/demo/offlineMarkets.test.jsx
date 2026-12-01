// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { clearDemoWalletId, markDemoWallet } from '../../../../packages/core/src/flows/demoMode.js';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { Home } from '../../../../packages/core/src/shared/routes/Home.jsx';
import { DispensersList } from '../../../../packages/core/src/shared/routes/DispensersList.jsx';
import { MyOrdersView } from '../../../../packages/core/src/shared/routes/MyOrdersView.jsx';

const WALLET = { id: 'party-demo-offline-wallet', name: 'PartyWallet Demo' };
const ACCOUNT = { id: 'party-demo-account', walletId: WALLET.id, index: 0 };
const ADDRESSES = {
    'bitcoin-mainnet': [{
        id: 'party-demo-btc', address: 'bc1qpartydemoowner0000000000000000000000001',
    }],
    'dogecoin-mainnet': [{
        id: 'party-demo-doge', address: 'DPartyDemoOwner1111111111111111111111',
    }],
};

function testMessaging() {
    const protocolReads = [];
    const protocolRead = (name, value = { data: [] }) => vi.fn(async () => {
        protocolReads.push(name);
        return value;
    });
    return {
        protocolReads,
        messaging: {
            listWallets: vi.fn(async () => [WALLET]),
            listAccounts: vi.fn(async () => [ACCOUNT]),
            getSettings: vi.fn(async () => ({ activeNetwork: 'mainnet', walletMode: 'full' })),
            getAddressesByChain: vi.fn(async () => ADDRESSES),
            getActiveAddresses: vi.fn(async () => Object.fromEntries(
                Object.entries(ADDRESSES).map(([chainId, rows]) => [chainId, rows[0]]),
            )),
            getWalletBalances: protocolRead('wallet balances', {}),
            getEscrowedTokens: protocolRead('escrowed tokens', { rows: [], partial: false }),
            getDispensersForSource: protocolRead('dispensers'),
            getDispensersForToken: protocolRead('market dispensers'),
            getOrdersForAddress: protocolRead('orders'),
            getOrderCancelsForAddress: protocolRead('order cancels'),
            getOrderDetail: protocolRead('order detail'),
            getSwapsForAddress: protocolRead('swaps'),
            getStakesForAddress: protocolRead('stakes'),
            getContractStakesForAddress: protocolRead('contract stakes'),
            getDepositsForAddress: protocolRead('deposits'),
            getMarkets: protocolRead('markets'),
        },
    };
}

function provider(messaging, child) {
    return <MessagingProvider shell="web" messaging={messaging}>{child}</MessagingProvider>;
}

function expectOffline(protocolReads) {
    expect(protocolReads).toEqual([]);
    expect(globalThis.fetch).not.toHaveBeenCalled();
}

afterEach(() => {
    cleanup();
    clearDemoWalletId();
    vi.unstubAllGlobals();
});

describe('PartyWallet demo market data', () => {
    it('renders Home DeFi orders and dispensers without protocol fetches', async () => {
        markDemoWallet(WALLET.id);
        vi.stubGlobal('fetch', vi.fn());
        const { messaging, protocolReads } = testMessaging();
        render(provider(messaging, (
            <Home activeWalletId={WALLET.id} activeAccountId={ACCOUNT.id} />
        )));

        fireEvent.click(await screen.findByRole('tab', { name: 'DeFi' }));
        await waitFor(() => {
            const text = [...document.querySelectorAll('[data-activity-row]')]
                .map((row) => row.textContent).join(' ');
            expect(text).toContain('Dispenser');
            expect(text).toContain('RAREPEPE');
            expect(text).toContain('Order');
            expect(text).toContain('PEPECASH');
        });
        expectOffline(protocolReads);
    });

    it('renders the Dispensers list from fixtures without protocol fetches', async () => {
        markDemoWallet(WALLET.id);
        vi.stubGlobal('fetch', vi.fn());
        const { messaging, protocolReads } = testMessaging();
        render(provider(messaging, (
            <DispensersList walletId={WALLET.id} onOpenDispenser={() => {}} onBack={() => {}} />
        )));

        expect(await screen.findByRole('button', {
            name: 'Open RAREPEPE dispenser #9621051',
        })).toBeInTheDocument();
        expectOffline(protocolReads);
    });

    it('renders My Orders from fixtures without protocol fetches', async () => {
        markDemoWallet(WALLET.id);
        vi.stubGlobal('fetch', vi.fn());
        const { messaging, protocolReads } = testMessaging();
        render(provider(messaging, (
            <MyOrdersView walletId={WALLET.id} accountId={ACCOUNT.id} onBack={() => {}} />
        )));

        const list = await screen.findByRole('list', { name: 'Orders' });
        expect(list.querySelectorAll('[data-order-row]').length).toBeGreaterThan(0);
        expect(screen.queryByText('No orders yet')).toBeNull();
        expectOffline(protocolReads);
    });
});
