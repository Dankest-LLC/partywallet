// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import {
    expirationOptionsForLimit,
    orderExpirationLimit,
} from '../../../../packages/core/src/shared/components/expirationChoice.jsx';
import {
    dogepartyOrderMinimumError,
    placeOrderExpirationPresets,
    PlaceOrderPanel,
} from '../../../../packages/core/src/shared/components/PlaceOrderPanel.jsx';
import { createOrderMinimumError } from '../../../../packages/core/src/shared/routes/CreateOrderForm.jsx';
import {
    publishWalletModes,
    resetWalletModes,
} from '../../../../packages/core/src/shared/hooks/useWalletMode.js';

afterEach(() => {
    cleanup();
    resetWalletModes();
    vi.restoreAllMocks();
});

describe('Dogeparty order limits', () => {
    it('offers long expiry presets through the measured Dogeparty cap', () => {
        const createOrderOptions = expirationOptionsForLimit(orderExpirationLimit('dogecoin-regtest'));

        expect(createOrderOptions.map(({ value }) => value))
            .toEqual(['default', '1m', '3m', 'custom']);
        expect(placeOrderExpirationPresets('dogecoin-regtest').map(({ id }) => id))
            .toEqual(['1d', '1w', '1m', 'default']);
    });

    it('refuses the measured trade-page sell below the 1 DOGE minimum', () => {
        expect(dogepartyOrderMinimumError({
            chainId: 'dogecoin-regtest',
            tick1: 'PWXDPSVN',
            tick2: 'DOGE',
            size: '0.5',
            total: '0.5',
        })).toBe('DOGE amount must be at least 1 DOGE.');
    });

    it('keeps the measured sell in the form and states the minimum', async () => {
        publishWalletModes({ wallets: [{ id: 'w', walletMode: 'full' }], activeWalletId: 'w' });
        const chainId = 'dogecoin-regtest';
        const address = { id: 'a1', address: 'protocol-address', source: 'hd', signerId: 's1' };
        const composeForConfirm = vi.fn();
        const messaging = {
            getAddressesByChain: vi.fn().mockResolvedValue({ [chainId]: [address] }),
            getActiveAddresses: vi.fn().mockResolvedValue({ [chainId]: address.id }),
            getWalletBalances: vi.fn().mockResolvedValue({
                [chainId]: [{
                    address: address.address,
                    balances: {
                        native: { tick: 'DOGE', quantity: '1000000000', divisibility: 8 },
                        tokens: [{ tick: 'PWXDPSVN', quantity: '1000000000', divisibility: 8 }],
                    },
                }],
            }),
            getSettings: vi.fn().mockResolvedValue({}),
            listWallets: vi.fn().mockResolvedValue([{ id: 'w', name: 'W', walletMode: 'full' }]),
            signerReady: vi.fn().mockResolvedValue({ ready: true }),
            getSignerStatus: vi.fn().mockResolvedValue({ status: 'unlocked' }),
            quoteProtocolFee: vi.fn().mockResolvedValue(null),
            composeForConfirm,
        };

        render(
            <MessagingProvider shell="desktop" messaging={messaging}>
                <PlaceOrderPanel
                    walletId="w"
                    chainId={chainId}
                    tick1="PWXDPSVN"
                    tick2="DOGE"
                    layout="trade"
                    view="market"
                    side="sell"
                    onSideChange={() => {}}
                />
            </MessagingProvider>,
        );

        fireEvent.change(await screen.findByLabelText('Price'), { target: { value: '1' } });
        fireEvent.change(screen.getByLabelText('Amount (PWXDPSVN)'), { target: { value: '0.5' } });
        fireEvent.click(screen.getByRole('button', { name: 'Place Order' }));

        expect(await screen.findByText('DOGE amount must be at least 1 DOGE.')).toBeInTheDocument();
        expect(composeForConfirm).not.toHaveBeenCalled();
    });

    it('accepts the minimum and does not apply it to Counterparty', () => {
        const order = {
            tick1: 'PWXDPSVN',
            tick2: 'DOGE',
            size: '1',
            total: '1',
        };

        expect(dogepartyOrderMinimumError({ chainId: 'dogecoin-regtest', ...order })).toBeNull();
        expect(dogepartyOrderMinimumError({
            chainId: 'bitcoin-regtest',
            tick1: 'PWCPSVN',
            tick2: 'BTC',
            size: '0.5',
            total: '0.5',
        })).toBeNull();
    });

    it('applies the same DOGE minimum to either native leg of Create Order', () => {
        expect(createOrderMinimumError({
            chainId: 'dogecoin-regtest',
            giveTick: 'PWXDPSVN',
            getTick: 'DOGE',
            giveAmount: '2',
            getAmount: '0.5',
        })).toBe('DOGE amount must be at least 1 DOGE.');
        expect(createOrderMinimumError({
            chainId: 'dogecoin-regtest',
            giveTick: 'DOGE',
            getTick: 'PWXDPSVN',
            giveAmount: '0.5',
            getAmount: '2',
        })).toBe('DOGE amount must be at least 1 DOGE.');
        expect(createOrderMinimumError({
            chainId: 'bitcoin-regtest',
            giveTick: 'PWCPSVN',
            getTick: 'BTC',
            giveAmount: '2',
            getAmount: '0.5',
        })).toBeNull();
    });
});
