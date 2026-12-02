// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { DestroyForm } from '../../../../packages/core/src/shared/routes/DestroyForm.jsx';
import { __clearTokenInfoCache } from '../../../../packages/core/src/shared/hooks/useTokenInfo.js';

const CHAINS = {
    Counterparty: {
        chainId: 'bitcoin-mainnet',
        address: '1BoatSLRHtKNngkdXEeobR76b53LETtpyT',
        tag: 'retired supply',
    },
    Dogeparty: {
        chainId: 'dogecoin-mainnet',
        address: 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF',
        tag: '',
    },
};

function sourceFor(chain) {
    return {
        id: `${chain.chainId}-source`,
        address: chain.address,
        publicKey: '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
        derivationPath: "m/44'/0'/0'/0/0",
        source: 'hd',
        signerId: 'software-signer',
    };
}

function renderDestroy(chain) {
    const source = sourceFor(chain);
    const messaging = {
        getAddressesByChain: vi.fn().mockResolvedValue({ [chain.chainId]: [source] }),
        getActiveAddresses: vi.fn().mockResolvedValue({ [chain.chainId]: source }),
        getSettings: vi.fn().mockResolvedValue({ walletMode: 'full' }),
        signerReady: vi.fn().mockResolvedValue({ ready: true }),
        getSignerStatus: vi.fn().mockResolvedValue({ status: 'unlocked' }),
        getTokenInfo: vi.fn().mockResolvedValue({
            chainId: chain.chainId,
            tick: 'PARTY',
            divisibility: 0,
            locks: {},
        }),
        getWalletBalances: vi.fn().mockResolvedValue({
            [chain.chainId]: [{
                address: source.address,
                balances: {
                    native: null,
                    tokens: [{ tick: 'PARTY', quantity: '10', divisibility: 0 }],
                },
                error: null,
            }],
        }),
        composeForConfirm: vi.fn(() => new Promise(() => {})),
        preflight: vi.fn(),
    };

    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <DestroyForm
                walletId="party-destroy"
                initialChainId={chain.chainId}
                initialTick="PARTY"
                initialFromAddress={chain.address}
                onBack={() => {}}
            />
        </MessagingProvider>,
    );
    return messaging;
}

afterEach(() => {
    cleanup();
    __clearTokenInfoCache();
    localStorage.clear();
});

describe('PartyWallet destroy form', () => {
    it.each(Object.entries(CHAINS))('emits the destruction tag on %s', async (_name, chain) => {
        const messaging = renderDestroy(chain);
        const tagField = await screen.findByRole('textbox', { name: 'Tag' });

        expect(screen.getByText('An optional note stored with this destruction.')).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText(/^Amount\b/), { target: { value: '1' } });
        if (chain.tag) fireEvent.change(tagField, { target: { value: chain.tag } });
        fireEvent.click(screen.getByRole('button', { name: 'Destroy' }));

        await waitFor(() => expect(messaging.composeForConfirm).toHaveBeenCalledTimes(1));
        expect(messaging.composeForConfirm.mock.calls[0][0].actionData).toEqual({
            action: 'DESTROY',
            params: {
                VERSION: '0',
                TICK: 'PARTY',
                AMOUNT: '1',
                TAG: chain.tag,
            },
        });
    });
});
