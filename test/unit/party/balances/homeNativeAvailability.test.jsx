// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { ToastHost } from '../../../../packages/core/src/shared/components/ToastHost.jsx';
import { Home } from '../../../../packages/core/src/shared/routes/Home.jsx';

const WALLET = { id: 'party-wallet', name: 'Party Wallet' };
const ADDRESS = 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF';

function messagingWith(getWalletBalances) {
    return {
        listWallets: vi.fn().mockResolvedValue([WALLET]),
        listAccounts: vi.fn().mockResolvedValue([]),
        getWalletBalances: vi.fn(getWalletBalances),
        getAddressesByChain: vi.fn().mockResolvedValue({
            'dogecoin-mainnet': [{ address: ADDRESS }],
        }),
        getActiveAddresses: vi.fn().mockResolvedValue({
            'dogecoin-mainnet': { address: ADDRESS },
        }),
        getSettings: vi.fn().mockResolvedValue({
            privacy: { priceDataEnabled: false, metadataFetchEnabled: false },
        }),
    };
}

function mountHome(messaging) {
    return render(
        <MessagingProvider shell="web" messaging={messaging}>
            <ToastHost>
                <Home activeWalletId={WALLET.id} />
            </ToastHost>
        </MessagingProvider>,
    );
}

async function settle() {
    for (let index = 0; index < 12; index += 1) {
        await act(async () => { await Promise.resolve(); });
    }
}

beforeEach(() => localStorage.clear());
afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
});

describe('PartyWallet Home native balance availability', () => {
    it('keeps the loading state while the first native balance read is pending', async () => {
        const messaging = messagingWith(() => new Promise(() => {}));

        mountHome(messaging);
        await settle();

        expect(screen.getByLabelText('Loading balances')).toBeInTheDocument();
        expect(document.body).not.toHaveTextContent('0.00000000');
        expect(document.body).not.toHaveTextContent('$0.00');
    });

    it('shows failed DOGE as unavailable while keeping its token rows', async () => {
        const unavailable = {
            'dogecoin-mainnet': [{
                address: ADDRESS,
                balances: {
                    native: null,
                    tokens: [{
                        tick: 'XDP', quantity: '250000000', divisibility: 8, displayName: 'XDP', imageUrl: null,
                    }],
                    unavailable: ['native'],
                    unavailableReason: 'Native DOGE balance request failed',
                },
                error: null,
                errorCode: null,
                retryAfterSeconds: null,
            }],
        };
        const messaging = messagingWith(() => Promise.resolve(unavailable));

        mountHome(messaging);
        await settle();

        expect(screen.getByText('Dogecoin')).toBeInTheDocument();
        expect(screen.getByText('Unavailable')).toBeInTheDocument();
        expect(screen.getByText('2.50000000')).toBeInTheDocument();
        expect(document.body).not.toHaveTextContent('0.00000000 DOGE');
    });

    it('offers Retry when the complete balance read fails', async () => {
        const failed = {
            'dogecoin-mainnet': [{
                address: ADDRESS,
                balances: null,
                error: 'Native DOGE balance request failed',
                errorCode: null,
                retryAfterSeconds: null,
            }],
        };
        const messaging = messagingWith(() => Promise.resolve(failed));

        mountHome(messaging);
        await settle();

        expect(document.body).toHaveTextContent("Couldn't load balances");
        expect(document.body).not.toHaveTextContent('0.00000000 DOGE');
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
        await settle();
        expect(messaging.getWalletBalances).toHaveBeenCalledTimes(2);
    });
});
