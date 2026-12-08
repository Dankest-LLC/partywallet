// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { BroadcastForm } from '../../../../packages/core/src/shared/routes/BroadcastForm.jsx';

const PROTOCOLS = [
    ['Counterparty', 'bitcoin-mainnet', '1BoatSLRHtKNngkdXEeobR76b53LETtpyT'],
    ['Dogeparty', 'dogecoin-mainnet', 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF'],
];

function messagingFor(chainId, address, {
    publicKey = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
    source: sourceType = 'hd',
} = {}) {
    const source = {
        id: `${chainId}-source`,
        address,
        publicKey,
        derivationPath: "m/44'/0'/0'/0/0",
        source: sourceType,
        signerId: 'software-signer',
        role: 'receive',
    };
    const methods = {
        getAddressesByChain: vi.fn(async () => ({ [chainId]: [source] })),
        getActiveAddresses: vi.fn(async () => ({ [chainId]: source.id })),
        getSettings: vi.fn(async () => ({ walletMode: 'full' })),
        signerReady: vi.fn(async () => ({ ready: true })),
        composeForConfirm: vi.fn(async () => ({
            psbt: 'aa00',
            encoding: 'psbt',
            actionString: 'BROADCAST',
            version: 0,
            chainId,
            decoded: { summary: 'Broadcast', details: [], warnings: [] },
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

function renderBroadcast(chainId, address, options) {
    const messaging = messagingFor(chainId, address, options);
    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <BroadcastForm
                walletId="party-broadcast"
                initialChainId={chainId}
                initialFromAddress={address}
                onBack={() => {}}
            />
        </MessagingProvider>,
    );
    return messaging;
}

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe.each(PROTOCOLS)('PartyWallet %s broadcast form', (_name, chainId, address) => {
    it('composes feed fields and accepts text beyond the old 250-character cap', async () => {
        const messaging = renderBroadcast(chainId, address);
        const message = await screen.findByRole('textbox', { name: 'Message' });
        const timestamp = screen.getByLabelText('Timestamp');
        const timestampInput = '2026-12-01T12:34';

        expect(message.getAttribute('maxlength')).toBeNull();
        fireEvent.change(message, { target: { value: 'x'.repeat(300) } });
        fireEvent.change(screen.getByRole('textbox', { name: 'Feed value' }), {
            target: { value: '12.5' },
        });
        fireEvent.change(screen.getByRole('textbox', { name: 'Fee fraction' }), {
            target: { value: '0.25' },
        });
        fireEvent.change(timestamp, { target: { value: timestampInput } });
        fireEvent.click(screen.getByRole('button', { name: 'Announce' }));

        await waitFor(() => expect(messaging.composeForConfirm).toHaveBeenCalledTimes(1));
        expect(messaging.composeForConfirm.mock.calls[0][0].actionData).toEqual({
            action: 'BROADCAST',
            params: {
                VERSION: '0',
                MESSAGE: 'x'.repeat(300),
                VALUE: '12.5',
                FEE_FRACTION: '0.25',
                TIMESTAMP: String(Math.floor(new Date(timestampInput).getTime() / 1000)),
            },
        });
    });
});

describe('PartyWallet broadcast text encoding', () => {
    it('refuses text over 52 bytes when the source public key is unavailable', async () => {
        const [, chainId, address] = PROTOCOLS[0];
        const messaging = renderBroadcast(chainId, address, { publicKey: null });
        fireEvent.change(await screen.findByRole('textbox', { name: 'Message' }), {
            target: { value: 'x'.repeat(53) },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Announce' }));

        expect(await screen.findAllByText(/Messages over 52 bytes need the source public key/)).not.toHaveLength(0);
        expect(messaging.composeForConfirm).not.toHaveBeenCalled();
    });
});

describe('PartyWallet Counterparty broadcast source refusal', () => {
    it('refuses a watch-only source before compose', async () => {
        const [, chainId, address] = PROTOCOLS[0];
        const messaging = renderBroadcast(chainId, address, { source: 'watch-only' });
        fireEvent.change(await screen.findByRole('textbox', { name: 'Message' }), {
            target: { value: 'watch-only announcement' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Announce' }));

        expect(await screen.findByText(
            'This address is watch-only, so it cannot sign transactions.',
        )).toBeInTheDocument();
        expect(messaging.composeForConfirm).not.toHaveBeenCalled();
    });
});
