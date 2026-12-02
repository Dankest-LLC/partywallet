// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// @vitest-environment jsdom

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../../packages/core/src/shared/hooks/useReachability.js', () => ({
    useReachability: () => ({ overall: 'online', refresh: vi.fn() }),
}));

import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { publishWalletModes, resetWalletModes } from '../../../../packages/core/src/shared/hooks/useWalletMode.js';
import { Send } from '../../../../packages/core/src/shared/routes/Send.jsx';

const BITCOIN_CHAIN_ID = 'bitcoin-mainnet';
const DOGECOIN_CHAIN_ID = 'dogecoin-mainnet';
const BITCOIN_FROM = 'bc1qsendersendersendersendersendersendersa';
const BITCOIN_TO = '1Donatet2LrNpuWByAnH8gc9Wh9zSzZuLC';
const DOGECOIN_FROM = 'D9uefRfDVZNHuog3QprZx8FbZvaw4fQAn8';
const DOGECOIN_TO = 'DDonateSk9p1NNwH4dur1Kev3YvSv349hQ';

function proxyMessaging(methods) {
    return new Proxy(methods, {
        get(target, property) {
            if (property in target) return target[property];
            if (typeof property !== 'string') return undefined;
            const stub = vi.fn().mockResolvedValue(null);
            target[property] = stub;
            return stub;
        },
    });
}

function mountSend(chainId, nativeTick) {
    publishWalletModes({
        wallets: [{ id: 'wallet-1', walletMode: 'full' }],
        activeWalletId: 'wallet-1',
    });
    const bitcoinAddress = {
        id: 'bitcoin-address',
        address: BITCOIN_FROM,
        publicKey: '02ab',
        derivationPath: "m/84'/0'/0'/0/0",
        source: 'hd',
    };
    const dogecoinAddress = {
        id: 'dogecoin-address',
        address: DOGECOIN_FROM,
        publicKey: '02cd',
        derivationPath: "m/44'/3'/0'/0/0",
        source: 'hd',
    };
    const messaging = proxyMessaging({
        getAddressesByChain: vi.fn().mockResolvedValue({
            [BITCOIN_CHAIN_ID]: [bitcoinAddress],
            [DOGECOIN_CHAIN_ID]: [dogecoinAddress],
        }),
        getActiveAddresses: vi.fn().mockResolvedValue({
            [BITCOIN_CHAIN_ID]: { id: bitcoinAddress.id, address: BITCOIN_FROM },
            [DOGECOIN_CHAIN_ID]: { id: dogecoinAddress.id, address: DOGECOIN_FROM },
        }),
        getAddressBalances: vi.fn().mockResolvedValue({
            native: { tick: nativeTick, quantity: '100000000', divisibility: 8 },
            tokens: [
                { tick: 'XCP', quantity: '100000000', divisibility: 8 },
                { tick: 'XDP', quantity: '100000000', divisibility: 8 },
            ],
        }),
        getSettings: vi.fn().mockResolvedValue({
            activeNetwork: 'mainnet',
            grace: { testSendThresholdSats: 0 },
            privacy: { formDraftTtlMs: 0 },
        }),
        listContacts: vi.fn().mockResolvedValue([]),
        getRecentDestinations: vi.fn().mockResolvedValue([]),
        getAddressHistory: vi.fn().mockResolvedValue([]),
        gatedSendReadiness: vi.fn().mockResolvedValue({ state: 'ungated' }),
        listMultisigReceiveAddresses: vi.fn().mockResolvedValue([]),
    });

    const view = render(
        <MessagingProvider shell="web" messaging={messaging}>
            <Send
                walletId="wallet-1"
                onBack={() => {}}
                prefill={{ chainId, tick: nativeTick }}
            />
        </MessagingProvider>,
    );
    return view;
}

afterEach(() => {
    cleanup();
    localStorage.clear();
    resetWalletModes();
    vi.restoreAllMocks();
});

describe('FreeWallet link Send prefill', () => {
    it.each([
        ['bitcoin', BITCOIN_CHAIN_ID, 'BTC', BITCOIN_TO, 'BTC', '0.50000000'],
        ['counterparty', BITCOIN_CHAIN_ID, 'BTC', BITCOIN_TO, 'XCP', '0.50000000'],
        ['dogecoin', DOGECOIN_CHAIN_ID, 'DOGE', DOGECOIN_TO, 'DOGE', '0.50000000'],
        ['dogeparty', DOGECOIN_CHAIN_ID, 'DOGE', DOGECOIN_TO, 'XDP', '0.50000000'],
    ])('prefills a pasted %s payment link', async (
        scheme,
        chainId,
        nativeTick,
        address,
        asset,
        expectedAmount,
    ) => {
        const { container } = mountSend(chainId, nativeTick);
        const input = `${scheme}:${address}?amount=0.5${asset === nativeTick ? '' : `&asset=${asset}`}`;
        const destination = await screen.findByLabelText('To');

        fireEvent.paste(destination, {
            clipboardData: { getData: () => input },
        });

        await waitFor(() => {
            expect(container.querySelector('#send-destination')).toHaveValue(address);
            expect(container.querySelector('#send-amount')).toHaveValue(expectedAmount);
            expect(screen.getByRole('button', { name: new RegExp(`^Asset: ${asset} on`) }))
                .toBeInTheDocument();
        }, { timeout: 1000 });
    });
});
