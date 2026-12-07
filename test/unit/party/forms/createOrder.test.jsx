// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import {
    defaultOrderExpirationSeconds,
    expirationOptionsForLimit,
    orderExpirationLimit,
    presetExpiresInput,
    toLocalDateTimeInput,
} from '../../../../packages/core/src/shared/components/expirationChoice.jsx';
import { CreateOrderForm } from '../../../../packages/core/src/shared/routes/CreateOrderForm.jsx';
import { pickOrderAsset } from '../../../helpers/orderAssetPicker.js';

const CHAINS = [
    ['Counterparty', 'bitcoin-mainnet', '1BoatSLRHtKNngkdXEeobR76b53LETtpyT'],
    ['Dogeparty', 'dogecoin-mainnet', 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF'],
];

function measuredOrderLimit(chainId) {
    return chainId.startsWith('bitcoin-')
        ? { defaultBlocks: 8064, maxBlocks: 65535, blockSeconds: 600 }
        : { defaultBlocks: 8064, maxBlocks: 129600, blockSeconds: 60 };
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
        getWalletBalances: vi.fn(async () => ({
            [chainId]: [{
                address,
                balances: {
                    native: { tick: chainId.startsWith('bitcoin-') ? 'BTC' : 'DOGE', quantity: '1000000000', divisibility: 8 },
                    tokens: [{ tick: 'PWFIXTURE', quantity: '1000000000', divisibility: 8 }],
                },
            }],
        })),
        getTokenInfo: vi.fn(async () => ({ divisibility: 8 })),
        getAutopayExposure: vi.fn(async () => ({ total: 0 })),
        quoteProtocolFee: vi.fn(async () => null),
        composeForConfirm: vi.fn(),
        signerReady: vi.fn(async () => ({ ready: true })),
        getSignerStatus: vi.fn(async () => ({ status: 'unlocked' })),
    };

    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <CreateOrderForm walletId="party-wallet" initialChainId={chainId} onBack={() => {}} />
        </MessagingProvider>,
    );
    return messaging;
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
        expect(expirationOptionsForLimit(limit)[0].label).toBe('Protocol default (8,064 blocks)');
        const defaultSeconds = 8064 * limit.blockSeconds;
        expect(defaultOrderExpirationSeconds(limit)).toBe(defaultSeconds);
        expect(presetExpiresInput('default', 1_700_000_000, defaultSeconds))
            .toBe(toLocalDateTimeInput(1_700_000_000 + defaultSeconds));
        expect(values).toContain('custom');
        if (chainId.startsWith('bitcoin-')) expect(values).toEqual(['default', '6m', '9m', '1y', 'custom']);
        else expect(values).toEqual(['default', '1m', '3m', 'custom']);
    });

    it('shows the corrected default label in Order Terms', async () => {
        renderCreateOrder(chainId, address);

        const terms = await screen.findByRole('button', { name: /^Order Terms/ });
        expect(terms).toHaveTextContent('Protocol default (8,064 blocks)');
        fireEvent.click(terms);
        const expiration = screen.getByRole('combobox', { name: 'Expiration' });
        expect(expiration).toHaveTextContent('Protocol default (8,064 blocks)');
        const expiresAt = Date.parse(screen.getByLabelText('Expires').value) / 1000;
        const expectedSeconds = 8_064 * measuredOrderLimit(chainId).blockSeconds;
        expect(expiresAt - Math.floor(Date.now() / 1000)).toBeGreaterThan(expectedSeconds - 61);
        expect(expiresAt - Math.floor(Date.now() / 1000)).toBeLessThanOrEqual(expectedSeconds);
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

    it('nets the posting fee from a native give balance before enabling review', async () => {
        const messaging = renderCreateOrder(chainId, address);
        await screen.findByRole('button', { name: /^Order Terms/ });
        await pickOrderAsset('give', 'PWFIXTURE');
        fireEvent.click(screen.getByRole('button', { name: 'Flip give and get' }));
        fireEvent.change(await screen.findByLabelText(/^Give amount/), { target: { value: '10' } });
        fireEvent.change(screen.getByLabelText(/^Get amount/), { target: { value: '2' } });

        expect(await screen.findByText('Give amount exceeds the available balance.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Place Order' })).toBeDisabled();
        expect(messaging.composeForConfirm).not.toHaveBeenCalled();
    });

    it('clears only the corrected get-amount banner while an over-balance error stands', async () => {
        renderCreateOrder(chainId, address);
        await screen.findByRole('button', { name: /^Order Terms/ });
        await pickOrderAsset('give', 'PWFIXTURE');
        const action = screen.getByRole('button', { name: 'Place Order' });

        await waitFor(() => expect(action).toBeEnabled());
        fireEvent.click(action);
        expect(await screen.findByText('Enter a positive amount to give.')).toBeInTheDocument();
        expect(action).toBeDisabled();
        fireEvent.change(await screen.findByLabelText(/^Give amount/), { target: { value: '0.1' } });
        expect(screen.queryByText('Enter a positive amount to give.')).not.toBeInTheDocument();
        await waitFor(() => expect(action).toBeEnabled());
        fireEvent.click(action);
        const getAmountError = chainId.startsWith('bitcoin-')
            ? 'Enter a positive amount of BTC to get.'
            : 'Enter a positive amount of DOGE to get.';
        expect(await screen.findByText(getAmountError)).toBeInTheDocument();
        expect(action).toBeDisabled();

        fireEvent.change(screen.getByLabelText(/^Give amount/), { target: { value: '0.2' } });
        expect(screen.getByText(getAmountError)).toBeInTheDocument();
        expect(action).toBeDisabled();

        fireEvent.change(screen.getByLabelText(/^Get amount/), { target: { value: '0.001' } });
        await waitFor(() => expect(action).toBeEnabled());
        fireEvent.change(screen.getByLabelText(/^Give amount/), { target: { value: '999999' } });
        expect(await screen.findByText('Give amount exceeds the available balance.')).toBeInTheDocument();
        expect(screen.queryByText(getAmountError)).not.toBeInTheDocument();
        expect(action).toBeDisabled();
    });
});

describe('PartyWallet Dogeparty create order minimum', () => {
    it('stops Create Order before compose when the DOGE get field is below one', async () => {
        const messaging = renderCreateOrder(
            'dogecoin-mainnet',
            'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF',
        );
        await screen.findByRole('button', { name: /^Order Terms/ });
        await pickOrderAsset('give', 'PWFIXTURE');
        fireEvent.change(await screen.findByLabelText(/^Give amount/), { target: { value: '2' } });
        fireEvent.change(screen.getByLabelText(/^Get amount/), { target: { value: '0.5' } });
        const action = screen.getByRole('button', { name: 'Place Order' });
        await waitFor(() => expect(action).toBeEnabled());
        fireEvent.click(action);

        expect(await screen.findByText('DOGE amount must be at least 1 DOGE.')).toBeInTheDocument();
        expect(messaging.composeForConfirm).not.toHaveBeenCalled();
    });
});
