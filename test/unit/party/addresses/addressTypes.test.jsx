// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { AddAddressModal } from '../../../../packages/core/src/shared/routes/AddAddressModal.jsx';
import { selectOptionLabels } from '../../../helpers/selectOption.js';

const SETTINGS = {
    schemaVersion: 1,
    activeNetwork: 'mainnet',
    fees: {
        'bitcoin-mainnet': { strategy: 'normal' },
        'dogecoin-mainnet': { strategy: 'normal' },
    },
};

function renderModal(chainId) {
    const messaging = {
        getSettings: async () => SETTINGS,
        getSupportedAddressTypes: async () => ({
            supported: ['p2pkh', 'p2sh-p2wpkh', 'p2wpkh', 'p2tr'],
        }),
        generateReceiveAddress: vi.fn(),
        generateDispenserAddress: vi.fn(),
    };
    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <AddAddressModal
                walletId="wallet-1"
                accountId="account-1"
                chainIds={[chainId]}
                initialChainId={chainId}
                onClose={() => {}}
            />
        </MessagingProvider>,
    );
}

describe('Add address protocol fields', () => {
    it('hides P2SH-P2WPKH and the Dispenser purpose on Counterparty', async () => {
        renderModal('bitcoin-mainnet');

        await waitFor(() => expect(
            selectOptionLabels(screen.getByRole('combobox', { name: 'Type' }))
                .some((label) => label.startsWith('P2WPKH')),
        ).toBe(true));
        const labels = selectOptionLabels(screen.getByRole('combobox', { name: 'Type' }));
        expect(labels.some((label) => label.startsWith('P2SH-P2WPKH'))).toBe(false);
        expect(screen.queryByRole('combobox', { name: 'Purpose' })).not.toBeInTheDocument();
    });

    it('keeps the Dispenser purpose on Dogeparty', async () => {
        renderModal('dogecoin-mainnet');

        expect(await screen.findByRole('combobox', { name: 'Purpose' })).toBeEnabled();
    });
});
