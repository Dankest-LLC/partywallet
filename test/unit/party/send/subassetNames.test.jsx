// @vitest-environment jsdom

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../../packages/core/src/shared/hooks/useReachability.js', () => ({
    useReachability: () => ({ overall: 'online', refresh: vi.fn() }),
}));

import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { publishWalletModes, resetWalletModes } from '../../../../packages/core/src/shared/hooks/useWalletMode.js';
import { Send } from '../../../../packages/core/src/shared/routes/Send.jsx';
import { TokenPicker } from '../../../../packages/core/src/shared/routes/TokenPicker.jsx';

const CHAIN_ID = 'bitcoin-mainnet';
const ASSET = 'A95428959439794439';
const LONGNAME = 'PWCPTHREE.kid';
const FROM = 'bc1qsendersendersendersendersendersendersa';
const TO = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';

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

function picker(title, onSelect) {
    const messaging = proxyMessaging({
        getSettings: vi.fn().mockResolvedValue({ privacy: {} }),
    });
    return render(
        <MessagingProvider shell="web" messaging={messaging}>
            <TokenPicker
                title={title}
                walletId="wallet-1"
                rows={[{
                    chainId: CHAIN_ID,
                    tick: ASSET,
                    displayName: LONGNAME,
                    quantity: '100',
                }]}
                kindFilter="tokens"
                kindLocked
                onSelect={onSelect}
                onBack={() => {}}
            />
        </MessagingProvider>,
    );
}

afterEach(() => {
    cleanup();
    localStorage.clear();
    resetWalletModes();
    vi.restoreAllMocks();
});

describe('PartyWallet subasset names', () => {
    it.each(['Send', 'Select Token'])('%s picker lists the stored-case long name', async (title) => {
        const onSelect = vi.fn();
        picker(title, onSelect);

        const option = await screen.findByRole('button', {
            name: new RegExp(`^Select ${LONGNAME.replace('.', '\\.')}`),
        });
        expect(option).toHaveTextContent(LONGNAME);
        fireEvent.click(option);
        expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({
            tick: ASSET,
            displayName: LONGNAME,
        }));
    });

    it('shows the long name on confirmation while composing the numeric asset id', async () => {
        publishWalletModes({
            wallets: [{ id: 'wallet-1', walletMode: 'full' }],
            activeWalletId: 'wallet-1',
        });
        const composeForConfirm = vi.fn().mockResolvedValue({
            psbtHex: '70736274ff',
            psbt: '70736274ff',
            actionString: `SEND|1|${ASSET}|10|${TO}`,
            chainId: CHAIN_ID,
            networkFeeSats: 1000,
            decoded: {
                summary: `Send 10 ${ASSET}`,
                details: [
                    { label: 'Token', value: ASSET },
                    { label: 'Amount', value: '10' },
                    { label: 'Destination', value: TO },
                ],
                warnings: [],
            },
            simulation: { deltas: [], notes: [] },
        });
        const address = {
            id: 'address-1',
            address: FROM,
            publicKey: '02ab',
            derivationPath: "m/84'/0'/0'/0/0",
            source: 'hd',
        };
        const messaging = proxyMessaging({
            getAddressesByChain: vi.fn().mockResolvedValue({ [CHAIN_ID]: [address] }),
            getActiveAddresses: vi.fn().mockResolvedValue({
                [CHAIN_ID]: { id: address.id, address: FROM },
            }),
            getAddressBalances: vi.fn().mockResolvedValue({
                native: { tick: 'BTC', quantity: '100000000', divisibility: 8 },
                tokens: [{
                    tick: ASSET,
                    quantity: '10000000000',
                    divisibility: 8,
                    displayName: LONGNAME,
                }],
            }),
            getSettings: vi.fn().mockResolvedValue({
                activeNetwork: 'mainnet',
                grace: { testSendThresholdSats: 0 },
                privacy: { formDraftTtlMs: 0 },
            }),
            updateSettings: vi.fn().mockResolvedValue({}),
            signerReady: vi.fn().mockResolvedValue({ ready: false }),
            getSignerStatus: vi.fn().mockResolvedValue({ unlocked: false }),
            listContacts: vi.fn().mockResolvedValue([]),
            getRecentDestinations: vi.fn().mockResolvedValue([]),
            getAddressHistory: vi.fn().mockResolvedValue([]),
            gatedSendReadiness: vi.fn().mockResolvedValue({ state: 'ungated' }),
            composeForConfirm,
            preflight: vi.fn().mockResolvedValue({ verdict: 'pass', findings: [] }),
            reserve: vi.fn().mockResolvedValue(null),
            releaseReservation: vi.fn().mockResolvedValue(null),
            listMultisigReceiveAddresses: vi.fn().mockResolvedValue([]),
        });

        render(
            <MessagingProvider shell="web" messaging={messaging}>
                <Send
                    walletId="wallet-1"
                    onBack={() => {}}
                    prefill={{
                        chainId: CHAIN_ID,
                        tick: ASSET,
                        displayName: LONGNAME,
                        address: TO,
                        amount: '10',
                    }}
                />
            </MessagingProvider>,
        );

        expect(await screen.findByRole('button', {
            name: `Asset: ${LONGNAME} on Bitcoin`,
        })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Send', exact: true }));

        expect(await screen.findByText(`Send 10 ${LONGNAME} to`)).toBeInTheDocument();
        await waitFor(() => expect(composeForConfirm).toHaveBeenCalled());
        expect(composeForConfirm.mock.calls[0][0]).toMatchObject({ tick: ASSET });
    });
});
