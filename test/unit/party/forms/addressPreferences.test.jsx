// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { AddressPreferencesForm } from '../../../../packages/core/src/shared/routes/AddressPreferencesForm.jsx';

const CHAINS = [
    ['Counterparty', 'bitcoin-mainnet', '1BoatSLRHtKNngkdXEeobR76b53LETtpyT'],
    ['Dogeparty', 'dogecoin-mainnet', 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF'],
];

function renderPreferences(chainId, address) {
    const source = {
        id: `${chainId}-source`,
        address,
        publicKey: '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
        derivationPath: "m/44'/0'/0'/0/0",
        source: 'hd',
        signerId: 'software-signer',
    };
    const target = {
        getAddressesByChain: vi.fn(async () => ({ [chainId]: [source] })),
        getActiveAddresses: vi.fn(async () => ({ [chainId]: source.id })),
        getSettings: vi.fn(async () => ({ walletMode: 'full' })),
        signerReady: vi.fn(async () => ({ ready: true })),
        getSignerStatus: vi.fn(async () => ({ status: 'unlocked' })),
        getAddressPreferences: vi.fn(async () => ({
            onChain: false,
            feePreference: 0,
            requireMemo: 0,
            dispenserPreference: 1,
        })),
        composeForConfirm: vi.fn(() => new Promise(() => {})),
    };
    const messaging = new Proxy(target, {
        get(value, prop) {
            if (prop in value) return value[prop];
            return vi.fn(async () => ({}));
        },
    });

    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <AddressPreferencesForm
                walletId="party-wallet"
                chainId={chainId}
                address={address}
                onBack={() => {}}
            />
        </MessagingProvider>,
    );
    return target;
}

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe.each(CHAINS)('PartyWallet %s address preferences', (_name, chainId, address) => {
    it('hides unsupported controls and composes the memo requirement as ADDRESS fields', async () => {
        const messaging = renderPreferences(chainId, address);

        const incoming = await screen.findByRole('button', { name: /^Incoming Sends/ });
        expect(screen.queryByRole('button', { name: /^Protocol Fee Handling/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Dispensers/ })).toBeNull();

        fireEvent.click(incoming);
        fireEvent.click(screen.getByRole('button', { name: /^Require memo on incoming sends:/ }));
        fireEvent.click(screen.getByRole('option', { name: 'Yes' }));
        fireEvent.click(screen.getByRole('button', { name: /^Update preferences$/i }));
        await screen.findByTestId('confirm-modal');
        expect(screen.queryByText('Protocol fee handling')).toBeNull();
        expect(screen.queryByText('Dispensers')).toBeNull();
        expect(screen.getByText('Incoming sends')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Approve' }));

        await vi.waitFor(() => expect(messaging.composeForConfirm).toHaveBeenCalledTimes(1));
        expect(messaging.composeForConfirm.mock.calls[0][0].actionData).toEqual({
            action: 'ADDRESS',
            params: {
                FEE_PREFERENCE: '2',
                REQUIRE_MEMO: '1',
                DISPENSER_PREFERENCE: '1',
            },
        });
    });
});
