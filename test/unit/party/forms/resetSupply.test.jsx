// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';
import {
    loadResetSupplyForm,
    ResetSupplyForm,
    resettableOwnedTokens,
} from '../../../../packages/party/src/forms/ResetSupplyForm.jsx';
import issuanceFixture from '../../../fixtures/counterparty/compose/issuance.json' with { type: 'json' };

vi.mock('../../../../packages/core/src/shared/routes/TokenPicker.jsx', () => ({
    TokenPicker: ({ rows, onSelect }) => (
        <section aria-label="Reset supply token picker">
            {rows.map((row) => (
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
    'bitcoin-mainnet': [{
        id: 'btc-owner',
        address: '1BoatSLRHtKNngkdXEeobR76b53LETtpyT',
        publicKey: '02ab',
        derivationPath: "m/44'/0'/0'/0/0",
        source: 'hd',
        signerId: 'software-signer',
    }],
    'dogecoin-mainnet': [{
        id: 'doge-owner',
        address: 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF',
        publicKey: '02cd',
        derivationPath: "m/44'/3'/0'/0/0",
        source: 'hd',
        signerId: 'software-signer',
    }],
};

const BALANCES = {
    'bitcoin-mainnet': [{
        address: ADDRESSES['bitcoin-mainnet'][0].address,
        balances: {
            native: { tick: 'BTC', quantity: '1' },
            tokens: [
                { tick: 'ALPHA', quantity: '1000' },
                { tick: 'PARTIAL', quantity: '999' },
                { tick: 'LOCKED', quantity: '1000' },
            ],
        },
    }],
    'dogecoin-mainnet': [{
        address: ADDRESSES['dogecoin-mainnet'][0].address,
        balances: {
            native: { tick: 'DOGE', quantity: '1' },
            tokens: [{ tick: 'BETA', quantity: '250000000' }],
        },
    }],
};

class LocalXChainSDK {
    constructor() {
        this.wallet = {};
        this.auth = {};
    }
}

function json(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

function makeMessaging() {
    const methods = {
        getAddressesByChain: vi.fn(async () => ADDRESSES),
        getActiveAddresses: vi.fn(async () => ({
            'bitcoin-mainnet': 'btc-owner',
            'dogecoin-mainnet': 'doge-owner',
        })),
        getSettings: vi.fn(async () => ({ walletMode: 'full' })),
        signerReady: vi.fn(async () => ({ ready: true })),
        getWalletBalances: vi.fn(async () => BALANCES),
        getOwnedTokens: vi.fn(async ({ chainId }) => (chainId === 'bitcoin-mainnet'
            ? [
                { tick: 'ALPHA', totalSupply: '1000', divisibility: 0, locked: false },
                { tick: 'PARTIAL', totalSupply: '1000', divisibility: 0, locked: false },
                { tick: 'LOCKED', totalSupply: '1000', divisibility: 0, locked: true },
            ]
            : [{ tick: 'BETA', totalSupply: '2.50000000', divisibility: 8, locked: false }])),
        getTokenInfo: vi.fn(async () => null),
        composeForConfirm: vi.fn(() => new Promise(() => {})),
    };
    return new Proxy(methods, {
        get(target, property) {
            if (property in target) return target[property];
            return vi.fn(async () => undefined);
        },
    });
}

function mountResetSupply(messaging = makeMessaging()) {
    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <ResetSupplyForm walletId="wallet-1" onBack={() => {}} />
        </MessagingProvider>,
    );
    return messaging;
}

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
});

describe('PartyWallet reset supply form', () => {
    it('exports the component through its lazy loader', async () => {
        const loaded = await loadResetSupplyForm();
        expect(loaded.ResetSupplyForm).toBe(ResetSupplyForm);
        expect(loaded.default).toBe(ResetSupplyForm);
    });

    it('keeps only unlocked tokens fully held at their owner address', () => {
        const rows = resettableOwnedTokens({
            balances: BALANCES,
            batches: Object.entries(ADDRESSES).map(([chainId, [source]]) => ({
                chainId,
                source,
                rows: chainId === 'bitcoin-mainnet'
                    ? [
                        { tick: 'ALPHA', totalSupply: '1000', locked: false },
                        { tick: 'PARTIAL', totalSupply: '1000', locked: false },
                        { tick: 'LOCKED', totalSupply: '1000', locked: true },
                    ]
                    : [{ tick: 'BETA', totalSupply: '2.50000000', divisibility: 8, locked: false }],
            })),
        });

        expect(rows.map((row) => `${row.chainId}:${row.tick}`)).toEqual([
            'bitcoin-mainnet:ALPHA',
            'dogecoin-mainnet:BETA',
        ]);
    });

    it.each([
        ['Counterparty', 'ALPHA', '7', 'bitcoin-mainnet'],
        ['Dogeparty', 'BETA', '7.5', 'dogecoin-mainnet'],
    ])('emits the reset ISSUE fields on %s', async (_protocol, tick, amount, chainId) => {
        const messaging = mountResetSupply();

        fireEvent.click(await screen.findByRole('button', { name: /Token: Select a token/i }));
        fireEvent.click(await screen.findByRole('button', { name: tick }));
        fireEvent.change(await screen.findByLabelText('New supply'), {
            target: { value: amount },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Reset Supply' }));

        await waitFor(() => expect(messaging.composeForConfirm).toHaveBeenCalledTimes(1));
        expect(messaging.composeForConfirm.mock.calls[0][0]).toMatchObject({
            walletId: 'wallet-1',
            chainId,
        });
        expect(messaging.composeForConfirm.mock.calls[0][0].actionData).toEqual({
            action: 'ISSUE',
            params: {
                VERSION: '0',
                TICK: tick,
                MINT_SUPPLY: amount,
                RESET: '1',
            },
        });
    });

    it('maps the form submission through the Counterparty composer', async () => {
        const requests = [];
        vi.stubGlobal('fetch', vi.fn(async (input) => {
            const url = new URL(String(input));
            requests.push(url);
            if (url.pathname.startsWith('/v2/assets/')) {
                return json({ result: { asset: 'ALPHA', divisible: false } });
            }
            if (url.pathname.endsWith('/compose/issuance')) {
                return json(issuanceFixture.response);
            }
            return json({ error: 'unexpected request' }, 400);
        }));
        const sdk = createPartySdkFactory(LocalXChainSDK)({
            network: 'bitcoin-mainnet',
            explorerUrl: 'https://counterparty.example',
        });
        const messaging = makeMessaging();
        messaging.composeForConfirm.mockImplementation(async ({ actionData, from }) => {
            await sdk.party.composeAction('issuance', {
                actionData,
                sourceAddress: from.address,
                publicKey: from.publicKey,
                change: from.address,
                feePerKb: 1000,
            });
            return new Promise(() => {});
        });
        mountResetSupply(messaging);

        fireEvent.click(await screen.findByRole('button', { name: /Token: Select a token/i }));
        fireEvent.click(await screen.findByRole('button', { name: 'ALPHA' }));
        fireEvent.change(await screen.findByLabelText('New supply'), {
            target: { value: '7' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Reset Supply' }));

        await waitFor(() => expect(requests.some(
            (url) => url.pathname.endsWith('/compose/issuance'),
        )).toBe(true));
        expect(Object.fromEntries(
            requests.find((url) => url.pathname.endsWith('/compose/issuance')).searchParams,
        )).toMatchObject({ asset: 'ALPHA', quantity: '7', reset: 'true' });
    });

    it('does not offer locked or partially held tokens', async () => {
        mountResetSupply();

        fireEvent.click(await screen.findByRole('button', { name: /Token: Select a token/i }));
        expect(await screen.findByRole('button', { name: 'ALPHA' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'BETA' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'PARTIAL' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'LOCKED' })).not.toBeInTheDocument();
    });

    it('lists the F3 Dogeparty numeric asset when detail supplies the current total', async () => {
        const chainId = 'dogecoin-regtest';
        const tick = 'A95428956661684100';
        const owner = { ...ADDRESSES['dogecoin-mainnet'][0], id: 'doge-regtest-owner' };
        const messaging = makeMessaging();
        messaging.getAddressesByChain.mockResolvedValue({ [chainId]: [owner] });
        messaging.getActiveAddresses.mockResolvedValue({ [chainId]: owner.id });
        messaging.getOwnedTokens.mockImplementation(async ({ chainId: requestedChainId }) => (
            requestedChainId === chainId
                ? [{ tick, totalSupply: null, divisibility: 8, locked: false }]
                : []
        ));
        messaging.getTokenInfo.mockResolvedValue({
            tick,
            totalSupply: '1000000000',
            divisibility: 8,
        });
        messaging.getWalletBalances.mockResolvedValue({
            [chainId]: [{
                address: owner.address,
                balances: {
                    native: { tick: 'DOGE', quantity: '1' },
                    tokens: [{ tick, quantity: '1000000000' }],
                },
            }],
        });
        mountResetSupply(messaging);

        fireEvent.click(await screen.findByRole('button', { name: /Token: Select a token/i }));
        fireEvent.click(await screen.findByRole('button', { name: tick }));

        expect(await screen.findByLabelText('From address')).toHaveValue(
            owner.address,
        );
        expect(messaging.getTokenInfo).toHaveBeenCalledWith({
            chainId,
            tick,
        });
    });
});
