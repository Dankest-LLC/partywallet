// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { Home } from '../../../../packages/core/src/shared/routes/Home.jsx';
import { isWalletDataWriteType } from '../../../../packages/core/src/shared/utils/broadcastRoutes.js';
import {
    _resetWalletDataStale,
    markWalletDataStale,
} from '../../../../packages/core/src/shared/utils/walletDataFreshness.js';

const WALLET = { id: 'party-wallet', name: 'Party Wallet' };
const CHAIN = 'bitcoin-mainnet';
const ADDRESS = 'bc1qownerownerownerownerownerownerownerown';

function messagingForRefill() {
    let refillConfirmed = false;
    const messaging = {
        listWallets: vi.fn(async () => [WALLET]),
        listAccounts: vi.fn(async () => []),
        getAddressesByChain: vi.fn(async () => ({ [CHAIN]: [{ address: ADDRESS }] })),
        getActiveAddresses: vi.fn(async () => ({ [CHAIN]: { address: ADDRESS } })),
        getWalletBalances: vi.fn(async () => ({
            [CHAIN]: [{
                address: ADDRESS,
                balances: {
                    native: { tick: 'BTC', quantity: '100000000', divisibility: 8 },
                    tokens: [{ tick: 'PARTY', quantity: refillConfirmed ? '989' : '992', divisibility: 0 }],
                },
            }],
        })),
        getEscrowedTokens: vi.fn(async () => ({
            rows: [{ tick: 'PARTY', amount: refillConfirmed ? '8' : '5', offers: { dispenser: 1 } }],
            partial: false,
        })),
        getSettings: vi.fn(async () => ({
            privacy: { priceDataEnabled: false, metadataFetchEnabled: false },
        })),
    };
    return {
        messaging,
        confirmRefill() {
            refillConfirmed = true;
            expect(isWalletDataWriteType('action.dispenser')).toBe(true);
            markWalletDataStale();
        },
    };
}

function mountHome(messaging) {
    return render(
        <MessagingProvider shell="web" messaging={messaging}>
            <Home activeWalletId={WALLET.id} />
        </MessagingProvider>,
    );
}

beforeEach(() => {
    localStorage.clear();
    _resetWalletDataStale();
});

afterEach(() => {
    cleanup();
    localStorage.clear();
    _resetWalletDataStale();
    vi.restoreAllMocks();
});

describe('PartyWallet Home escrow after refill', () => {
    it('refreshes the Home balance and escrow after a dispenser refill confirms', async () => {
        const { messaging, confirmRefill } = messagingForRefill();
        const firstHome = mountHome(messaging);

        expect(await screen.findByText('992')).toBeInTheDocument();
        expect(await screen.findByText('+ 5 in escrow')).toBeInTheDocument();

        firstHome.unmount();
        act(() => confirmRefill());
        mountHome(messaging);

        await waitFor(() => expect(messaging.getWalletBalances).toHaveBeenCalledTimes(2));
        expect(await screen.findByText('989')).toBeInTheDocument();
        expect(await screen.findByText('+ 8 in escrow')).toBeInTheDocument();
        expect(screen.queryByText('+ 5 in escrow')).not.toBeInTheDocument();
    });
});
