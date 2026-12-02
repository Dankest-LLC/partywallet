// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { TokenAdminForm } from '../../../../packages/core/src/shared/routes/TokenAdminForm.jsx';
import { __clearTokenInfoCache } from '../../../../packages/core/src/shared/hooks/useTokenInfo.js';

const CHAINS = {
    counterparty: {
        chainId: 'bitcoin-mainnet',
        address: '1BoatSLRHtKNngkdXEeobR76b53LETtpyT',
    },
    dogeparty: {
        chainId: 'dogecoin-mainnet',
        address: 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF',
    },
};

function addressFor(chain) {
    return {
        id: `${chain.chainId}-source`,
        address: chain.address,
        publicKey: '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
        derivationPath: "m/44'/0'/0'/0/0",
        source: 'hd',
        signerId: 'software-signer',
        role: 'receive',
    };
}

function messagingFor(chain, locks) {
    const source = addressFor(chain);
    const token = {
        chainId: chain.chainId,
        tick: 'PARTY',
        creator: source.address,
        locks,
    };
    const methods = {
        getAddressesByChain: vi.fn(async () => ({ [chain.chainId]: [source] })),
        getActiveAddresses: vi.fn(async () => ({ [chain.chainId]: source.id })),
        getSettings: vi.fn(async () => ({ walletMode: 'full' })),
        getTokenInfo: vi.fn(async () => token),
        signerReady: vi.fn(async () => ({ ready: true })),
        composeForConfirm: vi.fn(async ({ actionData }) => ({
            psbt: 'aa00',
            encoding: 'psbt',
            actionString: 'ISSUE',
            version: 3,
            chainId: chain.chainId,
            decoded: { summary: `Lock ${actionData.params.TICK}`, details: [], warnings: [] },
        })),
        preflight: vi.fn(async () => ({
            schemaVersion: 1,
            verdict: 'pass',
            restricted: false,
            checksRun: ['local'],
            findings: [],
            unverified: [],
            quote: null,
            stateHeight: 1,
            elapsedMs: 1,
        })),
        releaseEncoderInputs: vi.fn(async () => undefined),
        reserve: vi.fn(async () => ({ id: 'reservation' })),
        releaseReservation: vi.fn(async () => undefined),
    };
    return new Proxy(methods, {
        get(target, property) {
            if (property in target) return target[property];
            return vi.fn(async () => []);
        },
    });
}

function renderLock(chain, locks = {}) {
    const messaging = messagingFor(chain, locks);
    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <TokenAdminForm
                walletId="party-lock"
                mode="lock"
                initialChainId={chain.chainId}
                initialTick="PARTY"
                initialFromAddress={chain.address}
                onBack={() => {}}
            />
        </MessagingProvider>,
    );
    return messaging;
}

async function lockGroup() {
    return within(await screen.findByRole('group', { name: 'Lock flags' }));
}

afterEach(() => {
    cleanup();
    __clearTokenInfoCache();
    localStorage.clear();
});

describe('PartyWallet lock form', () => {
    it('shows supply and description locks on Counterparty', async () => {
        renderLock(CHAINS.counterparty);

        const group = await lockGroup();
        const supply = group.getByRole('switch', { name: 'Lock supply' });
        await waitFor(() => expect(supply).not.toBeDisabled());
        expect(group.getAllByRole('switch')).toHaveLength(2);
        expect(group.getByRole('switch', { name: 'Description' })).not.toBeDisabled();
        expect(screen.getByText('No one can issue more units')).toBeTruthy();
        expect(screen.queryByRole('switch', { name: /Max mint|Minting|Mint supply|Pause|Callback/ })).toBeNull();
    });

    it('shows only the supply lock on Dogeparty', async () => {
        renderLock(CHAINS.dogeparty);

        const group = await lockGroup();
        const supply = group.getByRole('switch', { name: 'Lock supply' });
        await waitFor(() => expect(supply).not.toBeDisabled());
        expect(group.getAllByRole('switch')).toHaveLength(1);
        expect(group.queryByRole('switch', { name: 'Description' })).toBeNull();
    });

    it('uses the mapped supply state without treating description as locked', async () => {
        renderLock(CHAINS.counterparty, { max_supply: true, description: false });

        const group = await lockGroup();
        const supply = group.getByRole('switch', { name: 'Lock supply (already locked)' });
        expect(supply).toBeChecked();
        expect(supply).toBeDisabled();
        expect(screen.getByText('Supply is already locked.')).toBeTruthy();
        expect(group.getByRole('switch', { name: 'Description' })).not.toBeChecked();
        expect(screen.queryByText('Everything is already locked for this protocol.')).toBeNull();
        expect(screen.getByRole('textbox', { name: 'Type LOCK to confirm' })).toBeTruthy();
    });

    it.each([
        ['Counterparty', CHAINS.counterparty, { max_supply: true, description: true }, 2],
        ['Dogeparty', CHAINS.dogeparty, { max_supply: true, description: true }, 1],
    ])('recognizes all available locks on %s', async (_name, chain, locks, count) => {
        renderLock(chain, locks);

        expect(await screen.findByText('Everything is already locked for this protocol.')).toBeTruthy();
        const switches = (await lockGroup()).getAllByRole('switch');
        expect(switches).toHaveLength(count);
        for (const control of switches) {
            expect(control).toBeChecked();
            expect(control).toBeDisabled();
        }
        expect(screen.queryByRole('textbox', { name: 'Type LOCK to confirm' })).toBeNull();
    });

    it.each([
        ['Counterparty', CHAINS.counterparty, true],
        ['Dogeparty', CHAINS.dogeparty, false],
    ])('composes only supported %s locks', async (_name, chain, hasDescription) => {
        const messaging = renderLock(chain);
        const group = await lockGroup();
        const supply = group.getByRole('switch', { name: 'Lock supply' });
        await waitFor(() => expect(supply).not.toBeDisabled());

        fireEvent.click(supply);
        if (hasDescription) fireEvent.click(group.getByRole('switch', { name: 'Description' }));
        fireEvent.change(screen.getByRole('textbox', { name: 'Type LOCK to confirm' }), {
            target: { value: 'LOCK' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Lock Token' }));

        await waitFor(() => expect(messaging.composeForConfirm).toHaveBeenCalledTimes(1));
        expect(messaging.composeForConfirm.mock.calls[0][0].actionData.params).toEqual({
            VERSION: '3',
            TICK: 'PARTY',
            LOCK_MAX_SUPPLY: '1',
            ...(hasDescription ? { LOCK_DESCRIPTION: '1' } : {}),
        });
    });
});
