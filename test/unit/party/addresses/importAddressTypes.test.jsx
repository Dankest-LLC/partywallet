// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { AddressList } from '../../../../packages/core/src/shared/routes/AddressList.jsx';
import { selectOptionLabels } from '../../../helpers/selectOption.js';

const SETTINGS = {
    schemaVersion: 1,
    activeNetwork: 'mainnet',
    fees: { 'bitcoin-mainnet': { strategy: 'normal' } },
};

describe('Import address protocol fields', () => {
    it('hides P2SH-P2WPKH on Counterparty', async () => {
        const messaging = {
            listWallets: vi.fn().mockResolvedValue([{ id: 'wallet-1', format: 'bip39' }]),
            listAccounts: vi.fn().mockResolvedValue([{ id: 'account-1', walletId: 'wallet-1' }]),
            getWalletBalances: vi.fn().mockResolvedValue({}),
            getAddressesByChain: vi.fn().mockResolvedValue({}),
            getActiveAddresses: vi.fn().mockResolvedValue({}),
            getSettings: vi.fn().mockResolvedValue(SETTINGS),
            getSupportedAddressTypes: vi.fn().mockResolvedValue({
                supported: ['p2pkh', 'p2sh-p2wpkh', 'p2wpkh'],
            }),
        };
        render(
            <MessagingProvider shell="web" messaging={messaging}>
                <AddressList walletId="wallet-1" accountId="account-1" onBack={() => {}} />
            </MessagingProvider>,
        );

        fireEvent.click(await screen.findByRole('button', { name: /Add or import address/i }));
        fireEvent.click(await screen.findByRole('menuitem', { name: /Import address/i }));
        const type = await screen.findByRole('combobox', { name: 'Address type' });
        expect(selectOptionLabels(type).some((label) => label.startsWith('P2SH-P2WPKH'))).toBe(false);
        expect(selectOptionLabels(type).some((label) => label.startsWith('P2WPKH'))).toBe(true);
    });
});
