// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { MintForm } from '../../../../packages/core/src/shared/routes/MintForm.jsx';
import { __clearTokenInfoCache } from '../../../../packages/core/src/shared/hooks/useTokenInfo.js';

vi.mock('../../../../packages/core/src/shared/routes/TokenPicker.jsx', () => ({
    TokenPicker: ({ rows, onSelect }) => (
        <section aria-label="Mint token picker">
            {rows === null ? <span>Loading owned tokens</span> : rows.map((row) => (
                <button
                    key={`${row.chainId}:${row.tick}`}
                    type="button"
                    onClick={() => onSelect(row)}
                >
                    {row.tick}
                </button>
            ))}
        </section>
    ),
}));

const ADDRESSES = {
    'bitcoin-mainnet': [
        {
            id: 'btc-owner',
            address: 'bc1qexampleexampleexampleexampleexampleex',
            publicKey: '02ab',
            derivationPath: "m/84'/0'/0'/0/0",
            source: 'hd',
        },
    ],
    'dogecoin-mainnet': [
        {
            id: 'doge-owner',
            address: 'DExampleExampleExampleExample1234',
            publicKey: '02cd',
            derivationPath: "m/44'/3'/0'/0/0",
            source: 'hd',
        },
    ],
};

function makeMessaging({ locked = false } = {}) {
    return {
        getAddressesByChain: vi.fn().mockResolvedValue(ADDRESSES),
        getActiveAddresses: vi.fn().mockResolvedValue({}),
        getSettings: vi.fn().mockResolvedValue({}),
        listContacts: vi.fn().mockResolvedValue([]),
        getOwnedTokens: vi.fn(({ chainId }) => Promise.resolve(chainId === 'bitcoin-mainnet'
            ? [
                { tick: 'ALPHA', locked: false },
                { tick: 'LOCKED', locked: true },
            ]
            : [{ tick: 'BETA', locked: false }])),
        getTokenInfo: vi.fn().mockResolvedValue({
            tick: 'ALPHA',
            divisibility: 0,
            maxSupply: '1000',
            totalSupply: '900',
            mintMax: '25',
            mintAddressMax: '10',
            mintStartBlock: 500,
            mintStopBlock: 600,
            locks: locked ? { mint: true } : {},
        }),
        getMintedAmountForAddress: vi.fn().mockResolvedValue({ amount: '9' }),
        getIndexerWatermark: vi.fn().mockResolvedValue({ watermark: 700 }),
        composeForConfirm: vi.fn(() => new Promise(() => {})),
        preflight: vi.fn(),
    };
}

function mountMint({ chainId = 'bitcoin-mainnet', initialTick = 'ALPHA', locked = false } = {}) {
    const messaging = makeMessaging({ locked });
    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <MintForm
                walletId="wallet-1"
                initialChainId={chainId}
                initialTick={initialTick}
                onBack={() => {}}
            />
        </MessagingProvider>,
    );
    return messaging;
}

afterEach(() => {
    cleanup();
    __clearTokenInfoCache();
});

describe('PartyWallet mint form', () => {
    it.each(['bitcoin-mainnet', 'dogecoin-mainnet'])(
        'hides XChain-only mint limits, windows, and destination on %s',
        async (chainId) => {
            const messaging = mountMint({ chainId });

            expect(await screen.findByText('No supply cap')).toBeInTheDocument();
            expect(screen.queryByLabelText('Destination')).not.toBeInTheDocument();
            expect(screen.queryByText(/available to mint/i)).not.toBeInTheDocument();
            expect(screen.queryByText(/per address/i)).not.toBeInTheDocument();
            expect(screen.queryByText(/block 500|block 600/i)).not.toBeInTheDocument();
            expect(screen.getByRole('button', { name: /max available/i })).toBeDisabled();
            expect(messaging.getMintedAmountForAddress).not.toHaveBeenCalled();
            expect(messaging.getIndexerWatermark).not.toHaveBeenCalled();

            fireEvent.click(screen.getByRole('button', { name: /^From / }));
            fireEvent.click(screen.getByRole('button', { name: 'About From address' }));
            expect(screen.getByText(
                'The address that owns the token, signs the issuance, and pays its network fee.',
            )).toBeInTheDocument();
            expect(screen.queryByText(/per-address cap/i)).not.toBeInTheDocument();

            fireEvent.change(screen.getByLabelText(/^Amount\b/), { target: { value: '1000' } });
            fireEvent.click(screen.getByRole('button', { name: 'Mint' }));
            await waitFor(() => expect(messaging.composeForConfirm).toHaveBeenCalled());

            fireEvent.click(screen.getByRole('button', { name: 'About Token' }));
            expect(screen.getByText(
                'The token you are issuing more of. Only unlocked tokens owned by this wallet are listed.',
            )).toBeInTheDocument();
            expect(screen.queryByText(/public minting open/i)).not.toBeInTheDocument();
        },
    );

    it('keeps the protocol lock notice while hiding XChain limits', async () => {
        mountMint({ locked: true });

        expect(await screen.findByText(
            'Minting ALPHA is permanently locked. No more can ever be minted.',
        )).toBeInTheDocument();
        expect(screen.queryByText('No supply cap')).not.toBeInTheDocument();
    });

    it('offers only unlocked tokens owned by wallet signing addresses', async () => {
        const messaging = mountMint({ initialTick: null });

        fireEvent.click(await screen.findByRole('button', { name: /Token: Select a token/i }));
        expect(await screen.findByRole('region', { name: 'Mint token picker' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'ALPHA' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'BETA' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'LOCKED' })).not.toBeInTheDocument();
        await waitFor(() => expect(messaging.getOwnedTokens).toHaveBeenCalledTimes(2));
        expect(messaging.getOwnedTokens).toHaveBeenCalledWith({
            chainId: 'bitcoin-mainnet',
            address: ADDRESSES['bitcoin-mainnet'][0].address,
        });
        expect(messaging.getOwnedTokens).toHaveBeenCalledWith({
            chainId: 'dogecoin-mainnet',
            address: ADDRESSES['dogecoin-mainnet'][0].address,
        });

        fireEvent.click(screen.getByRole('button', { name: 'BETA' }));
        fireEvent.change(await screen.findByLabelText(/^Amount\b/), { target: { value: '1' } });
        fireEvent.click(screen.getByRole('button', { name: 'Mint' }));
        await waitFor(() => expect(messaging.composeForConfirm).toHaveBeenCalled());
        expect(messaging.composeForConfirm.mock.calls[0][0]).toMatchObject({
            chainId: 'dogecoin-mainnet',
            from: {
                address: ADDRESSES['dogecoin-mainnet'][0].address,
                addressId: 'doge-owner',
            },
        });
    });
});
