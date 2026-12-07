// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { DividendForm } from '../../../../packages/core/src/shared/routes/DividendForm.jsx';

const hookMocks = vi.hoisted(() => ({
    balances: {},
    useTickBalance: vi.fn(({ tick }) => hookMocks.balances[tick] ?? '0'),
}));

vi.mock('../../../../packages/core/src/shared/hooks/useTickBalance.js', () => ({
    useTickBalance: hookMocks.useTickBalance,
}));

vi.mock('../../../../packages/core/src/shared/hooks/useProtocolFeeQuote.js', () => ({
    useProtocolFeeQuote: () => ({
        quote: { supported: true, valid: true, xchainFee: '1.00000000' },
        pending: false,
    }),
}));

vi.mock('../../../../packages/core/src/shared/routes/TokenPicker.jsx', () => ({
    TokenPicker: ({ purpose, title, onSelect }) => (
        <button
            type="button"
            data-testid="token-picker"
            data-purpose={purpose}
            onClick={() => onSelect({ tick: 'PAY' })}
        >
            {title}
        </button>
    ),
}));

const CHAINS = [
    ['Counterparty', 'bitcoin-mainnet', '1BoatSLRHtKNngkdXEeobR76b53LETtpyT', 'XCP'],
    ['Dogeparty', 'dogecoin-mainnet', 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF', 'XDP'],
];

function renderDividend(chainId, address, { initialTick } = {}) {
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
        getHoldersForToken: vi.fn(async () => ({
            tick: 'OWNED',
            total: 1,
            data: [{ address: `${address}-holder`, amount: '1' }],
        })),
        getTokenInfo: vi.fn(async ({ tick }) => ({
            chainId,
            tick,
            creator: address,
            totalSupply: '100000000',
            divisibility: 8,
            locks: {},
        })),
        composeForConfirm: vi.fn(async () => ({
            psbt: 'aa00', encoding: 'psbt', actionString: 'ACT', version: 1,
        })),
        preflight: vi.fn(async () => ({ verdict: 'pass', findings: [] })),
    };

    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <DividendForm
                walletId="party-wallet"
                initialChainId={chainId}
                initialTick={initialTick}
                onBack={() => {}}
            />
        </MessagingProvider>,
    );
    return messaging;
}

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    hookMocks.balances = {};
});

describe.each(CHAINS)('PartyWallet %s dividend form', (_name, chainId, address, protocolAsset) => {
    it('hides the refused memo control and opens an owned-token picker', async () => {
        renderDividend(chainId, address);

        const holderToken = await screen.findByRole('button', { name: /^Holder-of token:/i });
        expect(screen.queryByRole('button', { name: /^Memo/ })).toBeNull();

        fireEvent.click(holderToken);

        const picker = await screen.findByTestId('token-picker');
        expect(picker.textContent).toBe('Select Token');
        expect(picker.dataset.purpose).toBe('send');
    });

    it(`checks the ${protocolAsset} balance and accepts a sufficient fee balance`, async () => {
        hookMocks.balances = { PAY: '10', [protocolAsset]: '2', XCHAIN: '0' };
        const messaging = renderDividend(chainId, address, { initialTick: 'OWNED' });

        const dividendToken = await screen.findByRole('button', { name: /^Dividend token:/i });
        fireEvent.click(dividendToken);
        fireEvent.click(await screen.findByTestId('token-picker'));
        fireEvent.change(await screen.findByLabelText(/^Per-unit amount/i), {
            target: { value: '1' },
        });

        await waitFor(() => expect(hookMocks.useTickBalance).toHaveBeenCalledWith(
            expect.objectContaining({ chainId, tick: protocolAsset }),
        ));
        await waitFor(() => expect(messaging.getHoldersForToken).toHaveBeenCalled());
        fireEvent.click(screen.getByRole('button', { name: 'Pay Dividend' }));

        await waitFor(() => expect(messaging.composeForConfirm).toHaveBeenCalled());
        expect(document.body.textContent).not.toContain('but this address holds 0');
    });
});
