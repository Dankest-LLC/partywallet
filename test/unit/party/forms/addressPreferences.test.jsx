// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentAddressPreferences } from '../../../../packages/core/src/flows/addressPreferences.js';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { AddressPreferencesForm } from '../../../../packages/core/src/shared/routes/AddressPreferencesForm.jsx';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';

const CHAINS = [
    ['Counterparty', 'bitcoin-mainnet', '1BoatSLRHtKNngkdXEeobR76b53LETtpyT', 'counterparty'],
    ['Dogeparty', 'dogecoin-mainnet', 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF', 'dogeparty'],
];

class LocalXChainSDK {
    constructor() {
        this.wallet = {};
        this.auth = {};
    }
}

function json(body) {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
    });
}

function preferenceReads(protocol) {
    return globalThis.fetch.mock.calls.filter(([input, init]) => {
        if (protocol === 'counterparty') return String(input).includes('/v2/addresses/');
        if (!init?.body) return false;
        try {
            return JSON.parse(String(init.body)).method === 'get_broadcasts';
        } catch {
            return false;
        }
    });
}

function renderPreferences(chainId, address) {
    const source = {
        id: `${chainId}-source`,
        address,
        publicKey: '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
        derivationPath: "m/44'/0'/0'/0/0",
        source: 'hd',
        signerId: 'software-signer',
    };
    const sdk = createPartySdkFactory(LocalXChainSDK)({ network: chainId });
    const sdkRegistry = { get: vi.fn(() => sdk) };
    const target = {
        getAddressesByChain: vi.fn(async () => ({ [chainId]: [source] })),
        getActiveAddresses: vi.fn(async () => ({ [chainId]: source.id })),
        getSettings: vi.fn(async () => ({ walletMode: 'full' })),
        signerReady: vi.fn(async () => ({ ready: true })),
        getSignerStatus: vi.fn(async () => ({ status: 'unlocked' })),
        getAddressPreferences: vi.fn((request) => currentAddressPreferences({
            sdkRegistry,
            ...request,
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
    return { target, sdkRegistry };
}

beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (input, init) => {
        const url = String(input);
        if (url.includes('/v2/addresses/')) {
            return json({ result: { address_options: 0 } });
        }
        const request = JSON.parse(String(init?.body));
        expect(request.method).toBe('get_broadcasts');
        return json({ result: [{
            source: 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF',
            status: 'valid',
            text: 'options 0',
            tx_index: 100,
        }] });
    }));
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

describe.each(CHAINS)('PartyWallet %s address preferences', (_name, chainId, address, protocol) => {
    it('hides unsupported controls and composes the memo requirement as ADDRESS fields', async () => {
        const { target: messaging, sdkRegistry } = renderPreferences(chainId, address);

        const incoming = await screen.findByRole('button', { name: /^Incoming Sends/ });
        await vi.waitFor(() => expect(messaging.getAddressPreferences).toHaveBeenCalledTimes(1));
        expect(sdkRegistry.get).toHaveBeenCalledWith(chainId);
        await vi.waitFor(() => expect(preferenceReads(protocol)).toHaveLength(1));
        const firstRequest = preferenceReads(protocol)[0];
        if (protocol === 'counterparty') {
            expect(String(firstRequest[0])).toContain(`/v2/addresses/${address}/options`);
        } else {
            expect(JSON.parse(String(firstRequest[1].body))).toMatchObject({
                method: 'get_broadcasts',
                params: { filters: { field: 'source', op: '==', value: address } },
            });
        }
        expect(screen.queryByRole('button', { name: /^Protocol Fee Handling/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Dispensers/ })).toBeNull();

        fireEvent.click(incoming);
        fireEvent.click(screen.getByRole('button', { name: /^Require memo on incoming sends:/ }));
        fireEvent.click(screen.getByRole('option', { name: 'Yes' }));
        fireEvent.click(screen.getByRole('button', { name: /^Update preferences$/i }));
        await screen.findByTestId('confirm-modal');
        expect(preferenceReads(protocol)).toHaveLength(2);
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
