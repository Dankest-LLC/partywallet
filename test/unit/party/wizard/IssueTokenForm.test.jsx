// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { TokenWizard } from '../../../../packages/core/src/shared/routes/TokenWizard.jsx';

const CHAINS = [
    {
        name: 'Counterparty',
        chainId: 'bitcoin-mainnet',
        address: '1BoatSLRHtKNngkdXEeobR76b53LETtpyT',
    },
    {
        name: 'Dogeparty',
        chainId: 'dogecoin-mainnet',
        address: 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF',
    },
];

function addressFor({ chainId, address }) {
    return {
        id: `${chainId}-source`,
        address,
        publicKey: '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
        derivationPath: "m/44'/0'/0'/0/0",
        source: 'hd',
        signerId: 'software-signer',
        role: 'receive',
    };
}

function messagingFor(chain) {
    const source = addressFor(chain);
    const methods = {
        getAddressesByChain: vi.fn(async () => ({ [chain.chainId]: [source] })),
        getActiveAddresses: vi.fn(async () => ({ [chain.chainId]: source.id })),
        getSettings: vi.fn(async () => ({ walletMode: 'full' })),
        getTokenInfo: vi.fn(async () => null),
        signerReady: vi.fn(async () => ({ ready: true })),
        composeForConfirm: vi.fn(async ({ actionData }) => ({
            psbt: 'aa00',
            encoding: 'psbt',
            actionString: 'ISSUE',
            version: 1,
            chainId: chain.chainId,
            decoded: { summary: `Issue ${actionData.params.TICK}`, details: [], warnings: [] },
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

function renderWizard(messaging) {
    return render(
        <MessagingProvider shell="web" messaging={messaging}>
            <TokenWizard walletId="party-wizard" onBack={() => {}} />
        </MessagingProvider>,
    );
}

afterEach(() => {
    cleanup();
    localStorage.clear();
});

describe.each(CHAINS)('PartyWallet $name token wizard', (chain) => {
    it('renders only protocol issuance controls', async () => {
        renderWizard(messagingFor(chain));

        expect(await screen.findByLabelText('Ticker')).toBeTruthy();
        expect(screen.getByText(/4 to 12 uppercase letters/)).toBeTruthy();
        expect(screen.getByRole('switch', { name: /^Divisible/ })).toBeTruthy();
        expect(screen.getByRole('button', { name: /^Quantity/ })).toBeTruthy();
        expect(screen.getByRole('button', { name: /^Description/ })).toBeTruthy();
        expect(screen.getByRole('button', { name: /^Locks/ })).toBeTruthy();
        expect(screen.getByRole('button', { name: /^Transfer ownership/ })).toBeTruthy();

        expect(screen.queryByLabelText('Select template')).toBeNull();
        expect(document.querySelector('#issue-supply')).toBeNull();
        expect(document.querySelector('#publicMinting')).toBeNull();
        expect(document.querySelector('#issue-transfer-supply')).toBeNull();
        expect(document.querySelector('#lists')).toBeNull();
        expect(document.querySelector('#callback')).toBeNull();
        expect(document.querySelector('#issue-image-url')).toBeNull();
        expect(document.querySelector('#issue-lock-maxMint')).toBeNull();
        expect(document.querySelector('#issue-lock-minting')).toBeNull();
        expect(document.querySelector('#issue-lock-description')).toBeNull();
    });

    it('composes a protocol-compatible issuance', async () => {
        const messaging = messagingFor(chain);
        renderWizard(messaging);

        fireEvent.change(await screen.findByLabelText('Ticker'), { target: { value: 'pwtoken' } });
        fireEvent.click(screen.getByRole('button', { name: /^Quantity/ }));
        fireEvent.change(screen.getByRole('textbox', { name: 'Quantity' }), { target: { value: '12.5' } });
        fireEvent.click(screen.getByRole('button', { name: /^Description/ }));
        fireEvent.change(screen.getByRole('textbox', { name: 'Token description' }), {
            target: { value: 'PartyWallet issuance' },
        });
        fireEvent.click(screen.getByRole('button', { name: /^Locks/ }));
        fireEvent.click(screen.getByRole('switch', { name: 'Lock future issuance' }));
        fireEvent.click(screen.getByRole('button', { name: /^Transfer ownership/ }));
        fireEvent.change(screen.getByRole('textbox', { name: 'New owner address' }), {
            target: { value: chain.address },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Issue Token' }));

        await waitFor(() => expect(messaging.composeForConfirm).toHaveBeenCalledTimes(1));
        const params = messaging.composeForConfirm.mock.calls[0][0].actionData.params;
        expect(params).toEqual({
            VERSION: '0',
            TICK: 'PWTOKEN',
            DECIMALS: '8',
            MINT_SUPPLY: '12.5',
            LOCK_MAX_SUPPLY: '1',
            DESCRIPTION: 'PartyWallet issuance',
            TRANSFER: chain.address,
        });
        expect(params).not.toHaveProperty('MAX_SUPPLY');
        expect(params).not.toHaveProperty('TRANSFER_SUPPLY');
        expect(Object.keys(params).some((key) => key.startsWith('CALLBACK_'))).toBe(false);
    });
});
