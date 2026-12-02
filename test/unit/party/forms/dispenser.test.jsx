// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { DispenserForm } from '../../../../packages/core/src/shared/routes/DispenserForm.jsx';
import { dispenserFieldVisibility } from '../../../../packages/core/src/shared/utils/dispenserForm.js';
import { __clearTokenInfoCache } from '../../../../packages/core/src/shared/hooks/useTokenInfo.js';

const CHAINS = {
    'bitcoin-mainnet': 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq',
    'dogecoin-mainnet': 'DH5yaieqoZN36fDVciNyRueRGvGLR3mr7L',
};

async function drainMicrotasks(rounds = 12) {
    for (let i = 0; i < rounds; i += 1) await Promise.resolve();
}

async function mountForm(chainId) {
    const source = {
        id: `${chainId}-source`,
        address: CHAINS[chainId],
        publicKey: '02aa',
        derivationPath: chainId.startsWith('bitcoin-') ? "m/84'/0'/0'/0/0" : "m/44'/3'/0'/0/0",
        source: 'hd',
    };
    const target = {
        getAddressesByChain: vi.fn().mockResolvedValue({ [chainId]: [source] }),
        getActiveAddresses: vi.fn().mockResolvedValue({ [chainId]: source }),
        getSettings: vi.fn().mockResolvedValue({ privacy: { priceDataEnabled: false } }),
        getWalletBalances: vi.fn().mockResolvedValue({ [chainId]: [] }),
        getTokenInfo: vi.fn().mockResolvedValue({ tick: 'PARTY', divisibility: 8 }),
        composeForConfirm: vi.fn().mockResolvedValue({
            psbt: 'aa00', encoding: 'psbt', actionString: 'ACT', version: 1,
        }),
        preflight: vi.fn().mockResolvedValue({ verdict: 'pass', findings: [] }),
        signerReady: vi.fn().mockResolvedValue({ ready: true }),
        getSignerStatus: vi.fn().mockResolvedValue({ status: 'unlocked' }),
    };
    const messaging = new Proxy(target, {
        get(object, property) {
            if (property in object) return object[property];
            return vi.fn().mockResolvedValue({ rows: [] });
        },
    });

    await act(async () => {
        render(
            <MessagingProvider shell="web" messaging={messaging}>
                <DispenserForm
                    walletId={`wallet-${chainId}`}
                    initialChainId={chainId}
                    initialTick="PARTY"
                    onBack={() => {}}
                />
            </MessagingProvider>,
        );
        await drainMicrotasks();
    });
    return { messaging, source };
}

afterEach(() => {
    cleanup();
    __clearTokenInfoCache();
});

describe('PartyWallet dispenser form fields', () => {
    it.each(Object.keys(CHAINS))('hides unsupported inherited fields on %s', async (chainId) => {
        await mountForm(chainId);
        fireEvent.click(screen.getByRole('radio', { name: 'Full' }));

        expect(screen.queryByRole('button', { name: /^Buyers pay with:/ })).toBeNull();
        expect(screen.queryByLabelText(/Payment amount per fill/)).toBeNull();
        expect(screen.queryByRole('button', { name: /^Lists/ })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: /^Dispenser Terms/ }));
        expect(screen.queryByRole('button', { name: /^Fiat currency:/ })).toBeNull();
        expect(screen.queryByLabelText(/^Expiration/)).toBeNull();
        expect(screen.queryByLabelText(/^Expires/)).toBeNull();
        expect(screen.getByLabelText(/^Oracle address/)).toBeInTheDocument();

        expect(dispenserFieldVisibility(chainId)).toMatchObject({
            tokenPayment: false,
            tokenPaymentAmount: false,
            fiatCurrency: false,
            expirationPresets: false,
            allowBlockLists: false,
            freePeriodFeeRule: false,
        });
    });

    it('locks the Counterparty dispenser address to From', async () => {
        await mountForm('bitcoin-mainnet');
        fireEvent.click(screen.getByRole('button', { name: /^Dispenser Terms/ }));

        expect(screen.queryByRole('button', { name: 'Change dispenser address' })).toBeNull();
        expect(screen.getByLabelText('Dispenser address')).toHaveValue(CHAINS['bitcoin-mainnet']);
    });

    it('keeps Dogeparty dispenser address choices including Another address', async () => {
        await mountForm('dogecoin-mainnet');
        fireEvent.click(screen.getByRole('button', { name: /^Dispenser Terms/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Change dispenser address' }));

        expect(await screen.findByRole('button', { name: /^Another address/ })).toBeInTheDocument();
    });

    it.each(Object.keys(CHAINS))('requires and submits an oracle fiat amount on %s', async (chainId) => {
        const { messaging, source } = await mountForm(chainId);
        fireEvent.change(screen.getByLabelText(/^Give amount/), { target: { value: '1' } });
        fireEvent.change(screen.getByLabelText(/^Escrow amount/), { target: { value: '10' } });
        fireEvent.click(screen.getByRole('button', { name: /^Dispenser Terms/ }));
        fireEvent.change(screen.getByLabelText(/^Oracle address/), { target: { value: source.address } });

        fireEvent.click(screen.getByRole('button', { name: 'Create Dispenser' }));
        expect(screen.getByRole('alert', { name: 'Form errors' }))
            .toHaveTextContent('Enter the fiat amount this oracle prices per fill.');
        expect(messaging.composeForConfirm).not.toHaveBeenCalled();

        fireEvent.change(screen.getByLabelText(/^Fiat amount per fill/), { target: { value: '12.34' } });
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Create Dispenser' }));
            await drainMicrotasks();
        });
        await waitFor(() => expect(messaging.composeForConfirm).toHaveBeenCalledTimes(1));
        const params = messaging.composeForConfirm.mock.calls[0][0].actionData.params;
        expect(params).toMatchObject({
            GET_AMOUNT: '0',
            ORACLE_ADDRESS: source.address,
            FIAT_AMOUNT: '12.34',
        });
        expect(params).not.toHaveProperty('FIAT_CODE');
        expect(params).not.toHaveProperty('GET_TICK');
        expect(params).not.toHaveProperty('EXPIRATION');
        expect(params).not.toHaveProperty('ALLOW_LIST');
        expect(params).not.toHaveProperty('BLOCK_LIST');
    });
});
