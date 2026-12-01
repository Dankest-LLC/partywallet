// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { ToastHost } from '../../../../packages/core/src/shared/components/ToastHost.jsx';
import { Send } from '../../../../packages/core/src/shared/routes/Send.jsx';
import {
    publishWalletModes,
    resetWalletModes,
} from '../../../../packages/core/src/shared/hooks/useWalletMode.js';

vi.mock('../../../../packages/core/src/shared/routes/TokenPicker.jsx', () => ({
    TokenPicker: ({ title, onSelect }) => (
        <section aria-label={title}>
            {['BTC', 'PEPE'].map((tick) => (
                <button key={tick} type="button" onClick={() => onSelect({ chainId: 'bitcoin-mainnet', tick })}>
                    {`Pick ${tick}`}
                </button>
            ))}
        </section>
    ),
}));

const CHAIN_ID = 'bitcoin-mainnet';
const FROM = 'bc1qsendersendersendersendersendersendersa';
const ALICE = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';
const BOB = 'bc1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3qccfmv3';
const TXID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90112233445566778899aabbccddeeff0';

function mount() {
    publishWalletModes({ wallets: [{ id: 'wallet-1', walletMode: 'full' }], activeWalletId: 'wallet-1' });
    const base = {
        getAddressesByChain: vi.fn().mockResolvedValue({
            [CHAIN_ID]: [{
                id: 'address-1',
                address: FROM,
                publicKey: '02ab',
                derivationPath: "m/84'/0'/0'/0/0",
                source: 'hd',
            }],
        }),
        getActiveAddresses: vi.fn().mockResolvedValue({
            [CHAIN_ID]: { id: 'address-1', address: FROM },
        }),
        getAddressBalances: vi.fn().mockResolvedValue({
            native: { tick: 'BTC', quantity: '100000000', divisibility: 8 },
            tokens: [{ tick: 'PEPE', quantity: '1000', divisibility: 0 }],
        }),
        getSettings: vi.fn().mockResolvedValue({
            walletMode: 'full',
            activeNetwork: 'mainnet',
            grace: { testSendThresholdSats: 0 },
            privacy: { formDraftTtlMs: 0 },
        }),
        signerReady: vi.fn().mockResolvedValue({ ready: true }),
        getSignerStatus: vi.fn().mockResolvedValue({ unlocked: true }),
        listContacts: vi.fn().mockResolvedValue([]),
        getRecentDestinations: vi.fn().mockResolvedValue([]),
        getAddressHistory: vi.fn().mockResolvedValue([]),
        gatedSendReadiness: vi.fn().mockResolvedValue({ state: 'ungated' }),
        composeForConfirm: vi.fn().mockResolvedValue({
            psbt: '70736274ff',
            encoding: 'P2SH',
            actionString: 'SEND|1|PEPE|7',
            version: 1,
        }),
        sendToken: vi.fn().mockResolvedValue({ txid: TXID }),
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
    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <ToastHost>
                <Send walletId="wallet-1" onBack={() => {}} />
            </ToastHost>
        </MessagingProvider>,
    );
    return messaging;
}

async function addRecipient({ to, tick, amount }) {
    fireEvent.click(await screen.findByRole('button', { name: /Add Recipient/ }));
    fireEvent.change(await screen.findByLabelText(/^To$/), { target: { value: to } });
    fireEvent.click(screen.getByRole('button', { name: /^Token/ }));
    fireEvent.click(await screen.findByRole('button', { name: `Pick ${tick}` }));
    fireEvent.change(await screen.findByLabelText(/^Amount/, { selector: 'input' }), {
        target: { value: amount },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Add$/ }));
}

async function approve(messaging) {
    fireEvent.click(screen.getByRole('button', { name: /^Send$/ }));
    await waitFor(() => expect(messaging.composeForConfirm).toHaveBeenCalled());
    const approveButton = await screen.findByTestId('confirm-approve');
    await waitFor(() => expect(approveButton).toBeEnabled());
    fireEvent.click(approveButton);
    await waitFor(() => expect(messaging.sendToken).toHaveBeenCalled());
    return screen.findByRole('heading', { name: 'Broadcast pending' });
}

function resultRows(heading) {
    const summary = heading.closest('[data-transaction-status]').querySelector('dl');
    return within(summary).getAllByRole('term').map((term) => ({
        label: term.textContent,
        row: term.closest('div'),
    }));
}

afterEach(() => {
    cleanup();
    resetWalletModes();
    localStorage.clear();
});

describe('Send multi-send result', () => {
    it('lists the recipient and amount for every leg', async () => {
        const messaging = mount();
        fireEvent.click(await screen.findByRole('tab', { name: 'Multi' }));
        await addRecipient({ to: ALICE, tick: 'PEPE', amount: '7' });
        await addRecipient({ to: BOB, tick: 'PEPE', amount: '3' });

        const heading = await approve(messaging);
        const rows = resultRows(heading);

        expect(rows.map(({ label }) => label)).toEqual(['Amount 1', 'To 1', 'Amount 2', 'To 2', 'Network']);
        expect(rows[0].row).toHaveTextContent('7 PEPE');
        expect(within(rows[1].row).getByLabelText(ALICE)).toBeInTheDocument();
        expect(rows[2].row).toHaveTextContent('3 PEPE');
        expect(within(rows[3].row).getByLabelText(BOB)).toBeInTheDocument();
    });

    it('keeps the single-recipient result labels and values unchanged', async () => {
        const messaging = mount();
        fireEvent.change(await screen.findByLabelText(/^To$/), { target: { value: ALICE } });
        fireEvent.change(screen.getByLabelText(/^Amount \(/), { target: { value: '0.01' } });

        const heading = await approve(messaging);
        const rows = resultRows(heading);

        expect(rows.map(({ label }) => label)).toEqual(['Amount', 'To', 'Network']);
        expect(rows[0].row).toHaveTextContent('0.01 BTC');
        expect(within(rows[1].row).getByLabelText(ALICE)).toBeInTheDocument();
    });
});
