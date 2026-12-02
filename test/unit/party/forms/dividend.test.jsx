// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { DividendForm } from '../../../../packages/core/src/shared/routes/DividendForm.jsx';

vi.mock('../../../../packages/core/src/shared/routes/TokenPicker.jsx', () => ({
    TokenPicker: ({ purpose, title }) => (
        <div data-testid="token-picker" data-purpose={purpose}>{title}</div>
    ),
}));

const CHAINS = [
    ['Counterparty', 'bitcoin-mainnet', '1BoatSLRHtKNngkdXEeobR76b53LETtpyT'],
    ['Dogeparty', 'dogecoin-mainnet', 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF'],
];

function renderDividend(chainId, address) {
    const source = {
        id: `${chainId}-source`,
        address,
        publicKey: '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
        derivationPath: "m/44'/0'/0'/0/0",
        source: 'hd',
        signerId: 'software-signer',
    };
    const messaging = {
        getAddressesByChain: vi.fn(async () => ({ [chainId]: [source] })),
        getActiveAddresses: vi.fn(async () => ({ [chainId]: source.id })),
        getSettings: vi.fn(async () => ({ walletMode: 'full' })),
        signerReady: vi.fn(async () => ({ ready: true })),
        getSignerStatus: vi.fn(async () => ({ status: 'unlocked' })),
        getWalletBalances: vi.fn(async () => ({
            [chainId]: [{
                address,
                balances: {
                    native: { tick: chainId.startsWith('bitcoin-') ? 'BTC' : 'DOGE', quantity: '1' },
                    tokens: [{ tick: 'OWNED', quantity: '1', divisibility: 0 }],
                },
            }],
        })),
    };

    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <DividendForm walletId="party-wallet" initialChainId={chainId} onBack={() => {}} />
        </MessagingProvider>,
    );
}

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe.each(CHAINS)('PartyWallet %s dividend form', (_name, chainId, address) => {
    it('hides the refused memo control and opens an owned-token picker', async () => {
        renderDividend(chainId, address);

        const holderToken = await screen.findByRole('button', { name: /^Holder-of token:/i });
        expect(screen.queryByRole('button', { name: /^Memo/ })).toBeNull();

        fireEvent.click(holderToken);

        const picker = await screen.findByTestId('token-picker');
        expect(picker.textContent).toBe('Select Token');
        expect(picker.dataset.purpose).toBe('send');
    });
});
