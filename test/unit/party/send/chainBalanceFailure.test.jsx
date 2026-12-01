// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const refreshReachability = vi.hoisted(() => vi.fn());

vi.mock('../../../../packages/core/src/shared/hooks/useReachability.js', () => ({
    useReachability: () => ({ overall: 'degraded', refresh: refreshReachability }),
}));

import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { resetWalletModes } from '../../../../packages/core/src/shared/hooks/useWalletMode.js';
import { Send } from '../../../../packages/core/src/shared/routes/Send.jsx';

const BTC = 'bitcoin-mainnet';
const DOGE = 'dogecoin-mainnet';
const BTC_FROM = 'bc1qsendersendersendersendersendersendersa';
const DOGE_FROM = 'DHy1Qk7Zx8dCn4eW1sT9pVb2xKq3rLm5Ns';

const ADDRESSES = {
    [BTC]: [{
        id: 'btc-1',
        address: BTC_FROM,
        publicKey: '02ab',
        derivationPath: "m/84'/0'/0'/0/0",
        source: 'hd',
    }],
    [DOGE]: [{
        id: 'doge-1',
        address: DOGE_FROM,
        publicKey: '02cd',
        derivationPath: "m/44'/3'/0'/0/0",
        source: 'hd',
    }],
};

const BTC_BALANCE = {
    native: { tick: 'BTC', quantity: '100000000', divisibility: 8 },
    tokens: [],
};

function mount({ everyChainFails = false } = {}) {
    const readFailure = new Error('balance server unavailable');
    const base = {
        getAddressesByChain: vi.fn().mockResolvedValue(ADDRESSES),
        getActiveAddresses: vi.fn().mockResolvedValue({
            [BTC]: ADDRESSES[BTC][0],
            [DOGE]: ADDRESSES[DOGE][0],
        }),
        getAddressBalances: vi.fn((chainId) => (
            chainId === BTC && !everyChainFails
                ? Promise.resolve(BTC_BALANCE)
                : Promise.reject(readFailure)
        )),
        getWalletBalances: vi.fn().mockImplementation(async () => ({
            [BTC]: [{
                address: BTC_FROM,
                balances: everyChainFails ? null : BTC_BALANCE,
                error: everyChainFails ? readFailure.message : null,
            }],
            [DOGE]: [{ address: DOGE_FROM, balances: null, error: readFailure.message }],
        })),
        listWallets: vi.fn().mockResolvedValue([{
            id: 'wallet-1',
            name: 'Party Wallet',
            walletMode: 'full',
        }]),
        getSettings: vi.fn().mockResolvedValue({
            activeNetwork: 'mainnet',
            lastUsedChain: { mainnet: BTC },
            grace: { testSendThresholdSats: 0 },
        }),
        listContacts: vi.fn().mockResolvedValue([]),
        getRecentDestinations: vi.fn().mockResolvedValue([]),
    };
    const messaging = new Proxy(base, {
        get(target, property) {
            if (property in target) return target[property];
            if (typeof property !== 'string') return undefined;
            const stub = vi.fn().mockResolvedValue(null);
            target[property] = stub;
            return stub;
        },
    });

    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <Send walletId="wallet-1" accountId="account-1" onBack={() => {}} />
        </MessagingProvider>,
    );
    return messaging;
}

async function chooseNetwork(currentNetwork, nextNetwork) {
    const fromToggle = screen.getByRole('button', { name: /^From\b/ });
    if (fromToggle.getAttribute('aria-expanded') !== 'true') fireEvent.click(fromToggle);
    fireEvent.click(screen.getByRole('button', { name: `Network: ${currentNetwork}` }));
    fireEvent.click(await screen.findByRole('button', { name: `Select ${nextNetwork}` }));
}

afterEach(() => {
    cleanup();
    localStorage.clear();
    resetWalletModes();
    refreshReachability.mockReset();
    vi.restoreAllMocks();
});

describe('PartyWallet Send per-chain balance failures', () => {
    it('keeps a loaded chain usable and lets the chooser leave and return from a failed chain', async () => {
        mount();

        expect(await screen.findByRole('form', { name: 'Send' })).toBeInTheDocument();
        expect(await screen.findByText('1 BTC available')).toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: "Balances couldn't be checked" })).toBeNull();

        await chooseNetwork('Bitcoin', 'Dogecoin');

        expect(await screen.findByRole('heading', { name: "Balances couldn't be checked" }))
            .toBeInTheDocument();
        expect(screen.getByRole('form', { name: 'Send' })).toBeInTheDocument();
        expect(screen.queryByLabelText(/^To$/)).toBeNull();
        expect(screen.queryByRole('button', { name: /^Send$/ })).toBeNull();

        await chooseNetwork('Dogecoin', 'Bitcoin');

        await waitFor(() => {
            expect(screen.queryByRole('heading', { name: "Balances couldn't be checked" })).toBeNull();
        });
        expect(await screen.findByText('1 BTC available')).toBeInTheDocument();
        expect(screen.getByLabelText(/^To$/)).toBeInTheDocument();
    });

    it('keeps the existing retry state when every chain failed', async () => {
        mount({ everyChainFails: true });

        expect(await screen.findByRole('heading', { name: "Balances couldn't be checked" }))
            .toBeInTheDocument();
        expect(screen.queryByRole('form', { name: 'Send' })).toBeNull();
        expect(screen.getByRole('button', { name: 'Try Again' })).toBeInTheDocument();
    });
});
