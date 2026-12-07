// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import React from 'react';

const emptyStateTitles = vi.hoisted(() => []);

vi.mock('@xchain-wallet/core/ui', async (importOriginal) => {
    const actual = await importOriginal();
    const { createElement } = await import('react');
    return {
        ...actual,
        EmptyState: (props) => {
            emptyStateTitles.push(props.title);
            return createElement(actual.EmptyState, props);
        },
    };
});

import { MessagingProvider } from '../../../packages/core/src/shared/MessagingProvider.jsx';
import { Send } from '../../../packages/core/src/shared/routes/Send.jsx';

// The Asset field opens the token picker page inside Send; a stub with a
// Dogecoin choice keeps this case about the balance gate, not the picker.
vi.mock('../../../packages/core/src/shared/routes/TokenPicker.jsx', () => ({
    TokenPicker: ({ title, onSelect, onBack }) => (
        <section aria-label={title}>
            <h2>{title}</h2>
            <button type="button" onClick={() => onSelect({ chainId: 'dogecoin-mainnet', tick: 'DOGE' })}>Select Dogecoin</button>
            <button type="button" onClick={onBack}>Back</button>
        </section>
    ),
}));

const BTC = 'bitcoin-mainnet';
const DOGE = 'dogecoin-mainnet';
const BTC_FROM = 'bc1qsendersendersendersendersendersendersa';
const DOGE_FROM = 'DHy1Qk7Zx8dCn4eW1sT9pVb2xKq3rLm5Ns';
const DOGE_IMPORTED = 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF';
const EMPTY_TITLE = 'Nothing to send yet';

const balance = (tick, quantity) => ({
    native: { tick, quantity, divisibility: 8 },
    tokens: [],
});

function ChainPickerHarness({ messaging }) {
    return (
        <MessagingProvider shell="web" messaging={messaging}>
            <Send
                walletId="w"
                prefill={{ chainId: BTC, tick: 'BTC' }}
                onBack={() => {}}
            />
        </MessagingProvider>
    );
}

function mount({ fundedImported = false } = {}) {
    let finishDogeAddressRead = () => {};
    const btcBalance = balance('BTC', '100000000');
    const dogeBalance = balance('DOGE', fundedImported ? '0' : '200000000');
    const importedBalance = {
        native: { tick: 'DOGE', quantity: '0', divisibility: 8 },
        tokens: [{ tick: 'DOGI', quantity: '1', divisibility: 0 }],
    };
    const addresses = {
        [BTC]: [{ id: 'btc-1', address: BTC_FROM, publicKey: '02ab', derivationPath: "m/84'/0'/0'/0/0", source: 'hd' }],
        [DOGE]: [
            { id: 'doge-1', address: DOGE_FROM, publicKey: '02cd', derivationPath: "m/44'/3'/0'/0/0", source: 'hd' },
            ...(fundedImported ? [{
                id: 'doge-imported', address: DOGE_IMPORTED, publicKey: '02ef',
                derivationPath: null, source: 'imported-wif',
            }] : []),
        ],
    };
    // The picker reads each chain on its own (a third argument names the
    // chain); Send reads the whole wallet. Only Send's second read hangs.
    const sendWalletBalances = vi.fn()
        .mockResolvedValueOnce({
            [BTC]: [{ address: BTC_FROM, balances: btcBalance, error: null }],
        })
        .mockImplementation(() => (fundedImported
            ? Promise.resolve({
                [DOGE]: [
                    { address: DOGE_FROM, balances: dogeBalance, error: null },
                    { address: DOGE_IMPORTED, balances: importedBalance, error: null },
                ],
            })
            : new Promise(() => {})));
    const getWalletBalances = vi.fn((walletId, accountId, chainId) => {
        if (!chainId) return sendWalletBalances(walletId, accountId);
        return Promise.resolve({
            [BTC]: [{ address: BTC_FROM, balances: btcBalance, error: null }],
            [DOGE]: [{ address: DOGE_FROM, balances: dogeBalance, error: null }],
        });
    });
    const base = {
        getAddressesByChain: vi.fn().mockResolvedValue(addresses),
        getActiveAddresses: vi.fn().mockResolvedValue({
            [BTC]: { id: 'btc-1', address: BTC_FROM },
            [DOGE]: { id: 'doge-1', address: DOGE_FROM },
        }),
        getAddressBalances: vi.fn((chainId, address) => (
            chainId === BTC
                ? Promise.resolve(btcBalance)
                : fundedImported
                    ? Promise.resolve(address === DOGE_IMPORTED ? importedBalance : dogeBalance)
                    : new Promise((resolve) => { finishDogeAddressRead = () => resolve(dogeBalance); })
        )),
        getWalletBalances,
        getSettings: vi.fn().mockResolvedValue({
            walletMode: 'full',
            activeNetwork: 'mainnet',
            grace: { testSendThresholdSats: 0 },
        }),
        listContacts: vi.fn().mockResolvedValue([]),
        getRecentDestinations: vi.fn().mockResolvedValue([]),
    };
    const messaging = new Proxy(base, {
        get(target, prop) {
            if (prop in target) return target[prop];
            if (typeof prop !== 'string') return undefined;
            const stub = vi.fn().mockResolvedValue(null);
            target[prop] = stub;
            return stub;
        },
    });

    render(<ChainPickerHarness messaging={messaging} />);
    return { messaging, sendWalletBalances, finishDogeAddressRead: () => finishDogeAddressRead() };
}

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
});

describe('Send balance gate during a chain switch', () => {
    // The token picker takes the form's place while it is open, so the form
    // element is rebuilt on return; the form must still come straight back
    // (never the empty state) while the next balance read hangs.
    it('returns to the form and never flashes the empty state while the next balance read hangs', async () => {
        const { messaging, sendWalletBalances, finishDogeAddressRead } = mount();
        await screen.findByRole('form', { name: 'Send' });
        await screen.findByText('1 BTC available');
        emptyStateTitles.length = 0;

        fireEvent.click(screen.getByRole('button', { name: /^Asset: BTC/ }));
        fireEvent.click(await screen.findByRole('button', { name: /^Select Dogecoin\b/ }));

        expect(await screen.findByRole('form', { name: 'Send' })).toBeInTheDocument();
        await waitFor(() => expect(sendWalletBalances).toHaveBeenCalledTimes(2));
        expect(messaging.getAddressBalances).toHaveBeenCalledWith(DOGE, DOGE_FROM);
        expect(screen.getByRole('form', { name: 'Send' })).toBeInTheDocument();
        expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
        expect(emptyStateTitles).not.toContain(EMPTY_TITLE);
        expect(await screen.findByText('Balance unavailable')).toBeInTheDocument();

        await act(async () => { finishDogeAddressRead(); });
        await waitFor(() => expect(screen.getByText('2 DOGE available')).toBeInTheDocument());
        expect(screen.queryByText('Balance unavailable')).toBeNull();
        expect(screen.getByRole('form', { name: 'Send' })).toBeInTheDocument();
        expect(emptyStateTitles).not.toContain(EMPTY_TITLE);
    });

    it('selects a token-funded imported address and keeps the form after switching chains', async () => {
        const { messaging, sendWalletBalances } = mount({ fundedImported: true });
        await screen.findByRole('form', { name: 'Send' });
        emptyStateTitles.length = 0;

        fireEvent.click(screen.getByRole('button', { name: /^Asset: BTC/ }));
        fireEvent.click(await screen.findByRole('button', { name: /^Select Dogecoin\b/ }));

        await waitFor(() => expect(sendWalletBalances).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(screen.getByLabelText('From address')).toHaveValue(DOGE_IMPORTED));
        expect(messaging.getAddressBalances).toHaveBeenCalledWith(DOGE, DOGE_IMPORTED);
        expect(screen.getByRole('form', { name: 'Send' })).toBeInTheDocument();
        expect(emptyStateTitles).not.toContain(EMPTY_TITLE);
    });
});
