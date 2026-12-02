// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import {
    expirationOptionsForLimit,
    orderExpirationLimit,
} from '../../../../packages/core/src/shared/components/expirationChoice.jsx';
import { CreateOrderForm } from '../../../../packages/core/src/shared/routes/CreateOrderForm.jsx';

const CHAINS = [
    ['Counterparty', 'bitcoin-mainnet', '1BoatSLRHtKNngkdXEeobR76b53LETtpyT'],
    ['Dogeparty', 'dogecoin-mainnet', 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF'],
];

function measuredOrderLimit(chainId) {
    return chainId.startsWith('bitcoin-')
        ? { maxBlocks: 65535, blockSeconds: 600 }
        : { maxBlocks: 129600, blockSeconds: 60 };
}

function renderCreateOrder(chainId, address) {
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
    };

    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <CreateOrderForm walletId="party-wallet" initialChainId={chainId} onBack={() => {}} />
        </MessagingProvider>,
    );
}

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe.each(CHAINS)('PartyWallet %s create order form', (_name, chainId, address) => {
    it('hides fields refused by the protocol composer', async () => {
        renderCreateOrder(chainId, address);

        await screen.findByRole('button', { name: /^Order Terms/ });
        expect(screen.queryByLabelText('Receive at')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Ownership/ })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Lists/ })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Memo/ })).not.toBeInTheDocument();
    });

    it('derives expiry choices from the measured protocol ceiling', () => {
        const limit = measuredOrderLimit(chainId);
        const values = expirationOptionsForLimit(limit).map((option) => option.value);

        expect(orderExpirationLimit(chainId)).toEqual(limit);
        expect(expirationOptionsForLimit(limit)[0].label).toBe('Protocol default');
        expect(values).toContain('custom');
        if (chainId.startsWith('bitcoin-')) expect(values).toEqual(['default', '6m', '9m', '1y', 'custom']);
        else expect(values).toEqual(['default', '1m', '3m', 'custom']);
    });

    it('shows the corrected default label in Order Terms', async () => {
        renderCreateOrder(chainId, address);

        const terms = await screen.findByRole('button', { name: /^Order Terms/ });
        expect(terms).toHaveTextContent('Protocol default');
        fireEvent.click(terms);
        const expiration = screen.getByRole('combobox', { name: 'Expiration' });
        expect(expiration).toHaveTextContent('Protocol default');
        fireEvent.click(expiration);
        if (chainId.startsWith('bitcoin-')) {
            expect(screen.getByRole('option', { name: '6 months' })).toBeInTheDocument();
            expect(screen.getByRole('option', { name: '9 months' })).toBeInTheDocument();
            expect(screen.getByRole('option', { name: '1 year' })).toBeInTheDocument();
        } else {
            expect(screen.queryByRole('option', { name: '6 months' })).not.toBeInTheDocument();
            expect(screen.queryByRole('option', { name: '9 months' })).not.toBeInTheDocument();
            expect(screen.queryByRole('option', { name: '1 year' })).not.toBeInTheDocument();
        }
    });
});
