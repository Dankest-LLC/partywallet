// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import {
    FairMintForm,
    fairMintAction,
    loadFairMintForm,
} from '../../../../packages/party/src/forms/FairMintForm.jsx';
import { selectOption, selectOptionValues } from '../../../helpers/selectOption.js';

const BTC_SOURCE = {
    id: 'btc-source',
    address: 'bc1qexampleexampleexampleexampleexampleex',
    publicKey: '02ab',
    derivationPath: "m/84'/0'/0'/0/0",
    source: 'hd',
    signerId: 'software-signer',
};

const DOGE_SOURCE = {
    id: 'doge-source',
    address: 'DExampleExampleExampleExample1234',
    publicKey: '02cd',
    derivationPath: "m/44'/3'/0'/0/0",
    source: 'hd',
    signerId: 'software-signer',
};

const BTC_OTHER = {
    ...BTC_SOURCE,
    id: 'btc-other',
    address: '1Donatet2LrNpuWByAnH8gc9Wh9zSzZuLC',
    derivationPath: "m/84'/0'/0'/0/1",
};

const BTC_WATCH_ONLY = {
    ...BTC_OTHER,
    id: 'btc-watch-only',
    source: 'watch-only',
    signerId: null,
};

const MINTERS = [
    { asset: 'PAID', status: 'open', price: '1.25' },
    { asset: 'FREE', status: 'open', price: '0' },
    { asset: 'CLOSED', status: 'closed', price: '2' },
];

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((resolvePromise, rejectPromise) => {
        resolve = resolvePromise;
        reject = rejectPromise;
    });
    return { promise, resolve, reject };
}

function makeMessaging(overrides = {}) {
    return {
        getAddressesByChain: vi.fn().mockResolvedValue({
            'bitcoin-mainnet': [BTC_SOURCE],
            'dogecoin-mainnet': [DOGE_SOURCE],
        }),
        getActiveAddresses: vi.fn().mockResolvedValue({ 'bitcoin-mainnet': BTC_SOURCE.id }),
        getSettings: vi.fn().mockResolvedValue({}),
        listWallets: vi.fn().mockResolvedValue([{ id: 'wallet-1', walletMode: 'full' }]),
        signerReady: vi.fn().mockResolvedValue({ ready: true }),
        getAddressBalances: vi.fn().mockResolvedValue({
            native: { tick: 'BTC', quantity: '100000', divisibility: 8 },
            tokens: [],
        }),
        getOpenFairMinters: vi.fn().mockResolvedValue({ result: MINTERS }),
        ...overrides,
    };
}

function mountFairMint(onSubmitAction = vi.fn(), messagingOverrides = {}, initialChainId = 'bitcoin-mainnet') {
    const messaging = makeMessaging(messagingOverrides);
    render(
        <MessagingProvider shell="web" messaging={messaging}>
            <FairMintForm
                walletId="wallet-1"
                initialChainId={initialChainId}
                onBack={() => {}}
                onSubmitAction={onSubmitAction}
            />
        </MessagingProvider>,
    );
    return { messaging, onSubmitAction };
}

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
});

describe('PartyWallet fair mint form', () => {
    it('reads all open fair minters from the configured Counterparty regtest server', async () => {
        const openMinters = Array.from({ length: 6 }, (_, index) => ({
            asset: index === 0 ? 'PWFAIRMINTA' : `PWFAIRMINT${index}`,
            status: 'open',
            price: '0',
        }));
        const fetch = vi.fn().mockResolvedValue(new Response(
            JSON.stringify({ result: openMinters }),
            { status: 200, headers: { 'content-type': 'application/json' } },
        ));
        vi.stubGlobal('fetch', fetch);

        mountFairMint(vi.fn(), {
            getAddressesByChain: vi.fn().mockResolvedValue({ 'bitcoin-regtest': [BTC_SOURCE] }),
            getActiveAddresses: vi.fn().mockResolvedValue({ 'bitcoin-regtest': BTC_SOURCE.id }),
            getOpenFairMinters: undefined,
            getSettings: vi.fn().mockResolvedValue({
                sdkEndpoints: {
                    'bitcoin-regtest': {
                        custom: true,
                        explorerUrl: 'http://127.0.0.1:24000',
                    },
                },
            }),
        }, 'bitcoin-regtest');

        const minter = await screen.findByRole('combobox', { name: 'Fair minter' });
        await waitFor(() => expect(selectOptionValues(minter)).toHaveLength(6));

        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.mock.calls[0][0]).toBe(
            'http://127.0.0.1:24000/v2/fairminters?status=open',
        );
        expect(screen.queryByText('Open fair minters are unavailable.')).not.toBeInTheDocument();
    });

    it('lists only open Counterparty fair minters and emits a paid FAIRMINT action', async () => {
        const { messaging, onSubmitAction } = mountFairMint();
        const minter = await screen.findByRole('combobox', { name: 'Fair minter' });

        await waitFor(() => expect(minter).toHaveValue('FREE'));

        expect(selectOptionValues(minter)).toEqual(['FREE', 'PAID']);
        expect(screen.queryByText('CLOSED')).not.toBeInTheDocument();
        expect(messaging.getOpenFairMinters).toHaveBeenCalledWith({
            chainId: 'bitcoin-mainnet',
            status: 'open',
        });

        selectOption(minter, 'PAID');
        fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '2.5' } });
        fireEvent.click(screen.getByRole('button', { name: 'Fair Mint' }));

        await waitFor(() => expect(onSubmitAction).toHaveBeenCalledTimes(1));
        expect(onSubmitAction.mock.calls[0][0]).toEqual({
            action: 'FAIRMINT',
            params: { VERSION: '0', TICK: 'PAID', AMOUNT: '2.5' },
        });
        expect(onSubmitAction.mock.calls[0][1]).toMatchObject({
            walletId: 'wallet-1',
            chainId: 'bitcoin-mainnet',
            from: { address: BTC_SOURCE.address, addressId: BTC_SOURCE.id },
        });
    });

    it('shows normalized v2 price and quantity instead of atomic fair-minter values', async () => {
        mountFairMint(vi.fn(), {
            getOpenFairMinters: vi.fn().mockResolvedValue({ result: [{
                asset: 'ATOMIC',
                status: 'open',
                price: 50_000_000,
                price_normalized: '0.5',
                quantity_by_price: 100_000_000,
                quantity_by_price_normalized: '1',
            }] }),
        });

        const minter = await screen.findByRole('combobox', { name: 'Fair minter' });
        await waitFor(() => expect(minter).toHaveTextContent('ATOMIC: 0.5 XCP / 1 ATOMIC'));
        expect(minter).not.toHaveTextContent('50000000 XCP');
    });

    it('hides and omits quantity for a free fair minter', async () => {
        const { onSubmitAction } = mountFairMint();
        const minter = await screen.findByRole('combobox', { name: 'Fair minter' });

        await waitFor(() => expect(minter).toHaveValue('FREE'));
        expect(screen.queryByLabelText('Quantity')).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Fair Mint' }));

        await waitFor(() => expect(onSubmitAction).toHaveBeenCalledTimes(1));
        expect(onSubmitAction.mock.calls[0][0]).toEqual({
            action: 'FAIRMINT',
            params: { VERSION: '0', TICK: 'FREE' },
        });
    });

    it('refuses an empty signing source before composing', async () => {
        const onSubmitAction = vi.fn();
        const balanceRead = deferred();
        const { messaging } = mountFairMint(onSubmitAction, {
            getAddressBalances: vi.fn(() => balanceRead.promise),
        });

        await screen.findByRole('button', { name: 'Fair Mint' });
        await waitFor(() => expect(messaging.getAddressBalances).toHaveBeenCalledWith(
            'bitcoin-mainnet',
            BTC_SOURCE.address,
        ));
        await act(async () => {
            balanceRead.resolve({
                native: { tick: 'BTC', quantity: '0', divisibility: 8 },
                tokens: [],
            });
            await balanceRead.promise;
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        fireEvent.click(screen.getByRole('button', { name: 'Fair Mint' }));

        expect(await screen.findByText(
            'This wallet has no funds to send yet. Open Receive to add funds first.',
        )).toBeInTheDocument();
        expect(onSubmitAction).not.toHaveBeenCalled();
    });

    it('points to another funded signing address when the source has no BTC', async () => {
        const onSubmitAction = vi.fn();
        const sourceRead = deferred();
        const otherRead = deferred();
        const { messaging } = mountFairMint(onSubmitAction, {
            getAddressesByChain: vi.fn().mockResolvedValue({
                'bitcoin-mainnet': [BTC_SOURCE, BTC_OTHER],
            }),
            getActiveAddresses: vi.fn().mockResolvedValue({
                'bitcoin-mainnet': { id: BTC_SOURCE.id, address: BTC_SOURCE.address },
            }),
            getAddressBalances: vi.fn((_chainId, address) => (
                address === BTC_OTHER.address ? otherRead.promise : sourceRead.promise
            )),
        });

        await screen.findByRole('button', { name: 'Fair Mint' });
        await waitFor(() => expect(messaging.getAddressBalances).toHaveBeenCalledWith(
            'bitcoin-mainnet',
            BTC_SOURCE.address,
        ));
        await act(async () => {
            sourceRead.resolve({
                native: { tick: 'BTC', quantity: '0', divisibility: 8 },
                tokens: [],
            });
            await sourceRead.promise;
        });
        await waitFor(() => expect(messaging.getAddressBalances).toHaveBeenCalledTimes(2));
        await act(async () => {
            otherRead.resolve({
                native: { tick: 'BTC', quantity: '100000', divisibility: 8 },
                tokens: [],
            });
            await otherRead.promise;
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        fireEvent.click(screen.getByRole('button', { name: 'Fair Mint' }));

        expect(await screen.findByText(
            'This address holds no BTC. A send spends from one address, not from the whole wallet, so pick the address that holds it in the From field above.',
        )).toBeInTheDocument();
        expect(onSubmitAction).not.toHaveBeenCalled();
    });

    it('ignores funded watch-only addresses beside an empty signing source', async () => {
        const onSubmitAction = vi.fn();
        const balanceRead = deferred();
        const { messaging } = mountFairMint(onSubmitAction, {
            getAddressesByChain: vi.fn().mockResolvedValue({
                'bitcoin-mainnet': [BTC_SOURCE, BTC_WATCH_ONLY],
            }),
            getAddressBalances: vi.fn(() => balanceRead.promise),
        });

        await screen.findByRole('button', { name: 'Fair Mint' });
        await waitFor(() => expect(messaging.getAddressBalances).toHaveBeenCalledWith(
            'bitcoin-mainnet',
            BTC_SOURCE.address,
        ));
        await act(async () => {
            balanceRead.resolve({
                native: { tick: 'BTC', quantity: '0', divisibility: 8 },
                tokens: [],
            });
            await balanceRead.promise;
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        fireEvent.click(screen.getByRole('button', { name: 'Fair Mint' }));

        expect(await screen.findByText(
            'This wallet has no funds to send yet. Open Receive to add funds first.',
        )).toBeInTheDocument();
        expect(messaging.getAddressBalances).not.toHaveBeenCalledWith(
            'bitcoin-mainnet',
            BTC_WATCH_ONLY.address,
        );
        expect(onSubmitAction).not.toHaveBeenCalled();
    });

    it('composes when the source balance read fails', async () => {
        const onSubmitAction = vi.fn();
        const { messaging } = mountFairMint(onSubmitAction, {
            getAddressBalances: vi.fn().mockRejectedValue(new Error('balance unavailable')),
        });

        await screen.findByRole('button', { name: 'Fair Mint' });
        await waitFor(() => expect(messaging.getAddressBalances).toHaveBeenCalledWith(
            'bitcoin-mainnet',
            BTC_SOURCE.address,
        ));
        fireEvent.click(screen.getByRole('button', { name: 'Fair Mint' }));

        await waitFor(() => expect(onSubmitAction).toHaveBeenCalledTimes(1));
    });

    it('rejects missing or invalid paid quantities before emitting an action', async () => {
        const { onSubmitAction } = mountFairMint();
        const minter = await screen.findByRole('combobox', { name: 'Fair minter' });
        await waitFor(() => expect(minter).toHaveValue('FREE'));
        selectOption(minter, 'PAID');

        fireEvent.click(screen.getByRole('button', { name: 'Fair Mint' }));
        expect(await screen.findByText(/Quantity must be a positive number/)).toBeInTheDocument();
        expect(onSubmitAction).not.toHaveBeenCalled();

        fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '1.123456789' } });
        fireEvent.click(screen.getByRole('button', { name: 'Fair Mint' }));
        expect(onSubmitAction).not.toHaveBeenCalled();
    });

    it('keeps Dogeparty out of the network choices', async () => {
        mountFairMint();
        const network = await screen.findByRole('combobox', { name: 'Network' });

        await waitFor(() => expect(network).toHaveValue('bitcoin-mainnet'));
        expect(network).toHaveTextContent('Bitcoin');
        expect(network).toBeDisabled();
        expect(screen.queryByText(/Dogeparty/)).not.toBeInTheDocument();
    });

    it('refuses a Dogeparty deep link before loading or composing', async () => {
        const onSubmitAction = vi.fn();
        const { messaging } = mountFairMint(onSubmitAction, {}, 'dogecoin-mainnet');

        expect(await screen.findByText('Fair mint is not available on Dogeparty.')).toBeInTheDocument();
        expect(screen.queryByRole('combobox', { name: 'Network' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Fair Mint' })).not.toBeInTheDocument();
        expect(messaging.getOpenFairMinters).not.toHaveBeenCalled();
        expect(onSubmitAction).not.toHaveBeenCalled();
    });

    it('exports the action builder and lazy route loader', async () => {
        expect(fairMintAction(MINTERS[0], '3')).toEqual({
            action: 'FAIRMINT',
            params: { VERSION: '0', TICK: 'PAID', AMOUNT: '3' },
        });
        const loaded = await loadFairMintForm();
        expect(loaded.default).toBe(FairMintForm);
    });
});
