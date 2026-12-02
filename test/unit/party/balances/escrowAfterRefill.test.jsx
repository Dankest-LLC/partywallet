// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { Home } from '../../../../packages/core/src/shared/routes/Home.jsx';
import {
    _resetWalletDataStale,
    markWalletDataStale,
} from '../../../../packages/core/src/shared/utils/walletDataFreshness.js';
import { createPartyPendingConfirmationWatcher } from '../../../../packages/party/src/pending/PartyPendingConfirmationWatcher.js';

const WALLET = { id: 'party-wallet', name: 'Party Wallet' };
const CHAIN = 'bitcoin-mainnet';
const ADDRESS = 'bc1qownerownerownerownerownerownerownerown';

function messagingForRefill() {
    let refillConfirmed = false;
    let pollConfirmation = null;
    const txid = 'ab'.repeat(32);
    const getTransaction = vi.fn()
        .mockResolvedValueOnce({ tx_hash: txid, block_index: null })
        .mockImplementationOnce(async () => {
            refillConfirmed = true;
            return { tx_hash: txid, block_index: 901_234 };
        });
    const watcher = createPartyPendingConfirmationWatcher({
        getSdk: () => ({ partyWallet: true, getTransaction }),
        onConfirmed: () => markWalletDataStale(),
        setInterval: (poll) => {
            pollConfirmation = poll;
            return 1;
        },
        clearInterval: vi.fn(),
    });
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
        getTransaction,
        broadcastRefill() {
            watcher.watchBroadcast({ chainId: CHAIN, result: { txid } });
        },
        async poll() {
            await pollConfirmation();
        },
        stop() {
            watcher.stop();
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
        const refill = messagingForRefill();
        const { messaging } = refill;
        mountHome(messaging);

        expect(await screen.findByText('992')).toBeInTheDocument();
        expect(await screen.findByText('+ 5 in escrow')).toBeInTheDocument();

        refill.broadcastRefill();
        await act(() => refill.poll());
        expect(refill.getTransaction).toHaveBeenCalledTimes(1);
        expect(screen.getByText('992')).toBeInTheDocument();

        await act(() => refill.poll());

        await waitFor(() => expect(messaging.getWalletBalances).toHaveBeenCalledTimes(2));
        expect(await screen.findByText('989')).toBeInTheDocument();
        expect(await screen.findByText('+ 8 in escrow')).toBeInTheDocument();
        expect(screen.queryByText('+ 5 in escrow')).not.toBeInTheDocument();
        refill.stop();
    });
});
