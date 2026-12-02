// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { buildTokenOwnerGroups } from '../../../../packages/core/src/shared/components/TokenOwnerActions.jsx';
import { __clearTokenInfoCache } from '../../../../packages/core/src/shared/hooks/useTokenInfo.js';
import { TokenAdminForm } from '../../../../packages/core/src/shared/routes/TokenAdminForm.jsx';
import {
    DESCRIPTION_LOCKED_ISSUANCE_REASON,
    descriptionLockedIssuanceReason,
} from '../../../../packages/party/src/fields/descriptionLock.js';
import { ResetSupplyForm } from '../../../../packages/party/src/forms/ResetSupplyForm.jsx';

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

function messagingForDescriptionLock() {
    const tokenInfo = {
        chainId: CHAIN_ID,
        tick: TICK,
        creator: OWNER.address,
        totalSupply: '1000',
        divisibility: 0,
        locks: { max_supply: false, description: true },
    };
    const methods = {
        getAddressesByChain: vi.fn(async () => ({ [CHAIN_ID]: [OWNER] })),
        getActiveAddresses: vi.fn(async () => ({ [CHAIN_ID]: OWNER.id })),
        getSettings: vi.fn(async () => ({ walletMode: 'full' })),
        getTokenInfo: vi.fn(async () => tokenInfo),
        getOwnedTokens: vi.fn(async () => [{
            tick: TICK,
            totalSupply: '1000',
            divisibility: 0,
            locked: true,
        }]),
        getWalletBalances: vi.fn(async () => ({
            [CHAIN_ID]: [{
                address: OWNER.address,
                balances: {
                    native: { tick: 'BTC', quantity: '1' },
                    tokens: [{ tick: TICK, quantity: '1000' }],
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

function renderAdmin(mode) {
    const messaging = messagingForDescriptionLock();
    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <TokenAdminForm
                walletId="wallet-1"
                mode={mode}
                initialChainId={CHAIN_ID}
                initialTick={TICK}
                initialFromAddress={OWNER.address}
                onBack={() => {}}
            />
        </MessagingProvider>,
    );
    return messaging;
}

function actionsById(groups) {
    return Object.fromEntries(groups.flatMap((group) => group.actions).map((action) => [action.id, action]));
}

afterEach(() => {
    cleanup();
    __clearTokenInfoCache();
    localStorage.clear();
    vi.clearAllMocks();
});

describe('Counterparty description lock availability', () => {
    it('uses one refusal sentence only for Counterparty description locks', () => {
        expect(descriptionLockedIssuanceReason(CHAIN_ID, { locks: { description: true } }))
            .toBe(DESCRIPTION_LOCKED_ISSUANCE_REASON);
        expect(descriptionLockedIssuanceReason('dogecoin-mainnet', { locks: { description: true } }))
            .toBeNull();
        expect(descriptionLockedIssuanceReason(CHAIN_ID, { locks: { description: false } }))
            .toBeNull();
    });

    it.each([
        ['lock', 'Lock Token'],
        ['description', 'Update Description'],
        ['transfer', 'Transfer Ownership'],
    ])('stops %s in the token admin form before review', async (mode, buttonName) => {
        const messaging = renderAdmin(mode);

        expect(await screen.findByText(DESCRIPTION_LOCKED_ISSUANCE_REASON)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: buttonName })).toHaveAttribute('aria-disabled', 'true');
        fireEvent.click(screen.getByRole('button', { name: buttonName }));
        expect(messaging.composeForConfirm).not.toHaveBeenCalled();
    });

    it('tells owners to lock the description last', async () => {
        renderAdmin('lock');

        expect(await screen.findByText(/Lock the description last\./)).toBeInTheDocument();
    });

    it('keeps reset supply visible but unavailable for the selected token', async () => {
        const messaging = messagingForDescriptionLock();
        render(
            <MessagingProvider shell="web" messaging={messaging}>
                <ResetSupplyForm
                    walletId="wallet-1"
                    initialChainId={CHAIN_ID}
                    initialTick={TICK}
                    initialFromAddress={OWNER.address}
                    onBack={() => {}}
                />
            </MessagingProvider>,
        );

        expect(await screen.findByText(DESCRIPTION_LOCKED_ISSUANCE_REASON)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Reset Supply' })).toBeDisabled();
        expect(messaging.getTokenInfo).toHaveBeenCalledWith({ chainId: CHAIN_ID, tick: TICK });
        expect(messaging.composeForConfirm).not.toHaveBeenCalled();
    });

    it('marks issuance owner actions unavailable without affecting Dogeparty', () => {
        const handlers = {
            onLock: vi.fn(),
            onMint: vi.fn(),
            onUpdateDescription: vi.fn(),
            onTransferOwnership: vi.fn(),
        };
        const base = {
            sleepState: { paused: false },
            handlers,
            owner: OWNER.address,
        };
        const counterparty = actionsById(buildTokenOwnerGroups({
            ...base,
            assetInfo: { chainId: CHAIN_ID, description_locked: true, locks: {} },
        }));
        for (const id of ['lock-settings', 'mint', 'description', 'transfer']) {
            expect(counterparty[id]).toMatchObject({
                disabled: true,
                disabledReason: DESCRIPTION_LOCKED_ISSUANCE_REASON,
                reason: DESCRIPTION_LOCKED_ISSUANCE_REASON,
            });
            expect(counterparty[id].onSelect).toBeUndefined();
        }

        const dogeparty = actionsById(buildTokenOwnerGroups({
            ...base,
            assetInfo: { chainId: 'dogecoin-mainnet', description_locked: true, locks: {} },
        }));
        for (const id of ['lock-settings', 'mint', 'description', 'transfer']) {
            expect(dogeparty[id].disabled).toBe(false);
        }
    });
});
