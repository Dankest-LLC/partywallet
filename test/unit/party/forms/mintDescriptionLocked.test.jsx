// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { __clearTokenInfoCache } from '../../../../packages/core/src/shared/hooks/useTokenInfo.js';
import { MintForm } from '../../../../packages/core/src/shared/routes/MintForm.jsx';
import { DESCRIPTION_LOCKED_ISSUANCE_REASON } from '../../../../packages/party/src/fields/descriptionLock.js';

const CHAIN_ID = 'bitcoin-mainnet';
const TICK = 'LOCKEDDESC';
const OWNER = {
    id: 'owner',
    address: '1BoatSLRHtKNngkdXEeobR76b53LETtpyT',
    publicKey: '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
    derivationPath: "m/44'/0'/0'/0/0",
    source: 'hd',
    signerId: 'software-signer',
};

function descriptionLockedMessaging() {
    const tokenInfo = {
        chainId: CHAIN_ID,
        tick: TICK,
        creator: OWNER.address,
        totalSupply: '1000',
        divisibility: 0,
        locked: false,
        locks: { description: true },
    };
    const methods = {
        getAddressesByChain: vi.fn(async () => ({ [CHAIN_ID]: [OWNER] })),
        getActiveAddresses: vi.fn(async () => ({ [CHAIN_ID]: OWNER.id })),
        getSettings: vi.fn(async () => ({ walletMode: 'full' })),
        listContacts: vi.fn(async () => []),
        getOwnedTokens: vi.fn(async () => [{
            tick: TICK,
            totalSupply: '1000',
            divisibility: 0,
            locked: false,
        }]),
        getTokenInfo: vi.fn(async () => tokenInfo),
        getWalletBalances: vi.fn(async () => ({
            [CHAIN_ID]: [{
                address: OWNER.address,
                balances: {
                    native: { tick: 'BTC', quantity: '1' },
                    tokens: [{ tick: TICK, quantity: '1000', divisibility: 0 }],
                },
            }],
        })),
        signerReady: vi.fn(async () => ({ ready: true })),
        composeForConfirm: vi.fn(async () => ({ psbt: 'aa00' })),
    };
    return new Proxy(methods, {
        get(target, property) {
            if (property in target) return target[property];
            return vi.fn(async () => []);
        },
    });
}

afterEach(() => {
    cleanup();
    __clearTokenInfoCache();
    localStorage.clear();
    vi.clearAllMocks();
});

describe('Mint form Counterparty description lock', () => {
    it('marks an All actions token choice unavailable before accepting an amount', async () => {
        const messaging = descriptionLockedMessaging();
        render(
            <MessagingProvider shell="web" messaging={messaging}>
                <MintForm walletId="wallet-1" onBack={() => {}} />
            </MessagingProvider>,
        );

        fireEvent.click(await screen.findByRole('button', { name: /Token: Select a token/i }));
        fireEvent.click(await screen.findByRole('button', { name: new RegExp(`Select ${TICK}`, 'i') }));

        expect(await screen.findByText(DESCRIPTION_LOCKED_ISSUANCE_REASON)).toBeInTheDocument();
        expect(screen.getByLabelText(/^Amount\b/)).toHaveValue('');
        expect(screen.getByLabelText(/^Amount\b/)).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Mint' })).toBeDisabled();
        expect(messaging.getTokenInfo).toHaveBeenCalledWith({
            chainId: CHAIN_ID,
            tick: TICK,
            demo: false,
        });
        fireEvent.click(screen.getByRole('button', { name: 'Mint' }));
        await waitFor(() => expect(messaging.composeForConfirm).not.toHaveBeenCalled());
    });
});
