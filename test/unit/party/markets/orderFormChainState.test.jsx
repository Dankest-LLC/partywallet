// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    orderGiveAvailableBalance,
    orderAssetSearchScoped,
    useOrderGiveBalance,
} from '../../../../packages/party/src/order/orderForm.js';

function deferred() {
    let resolve;
    const promise = new Promise((done) => { resolve = done; });
    return { promise, resolve };
}

function balanceEntry(address, tick, quantity, divisibility = 8) {
    return {
        address,
        balances: {
            native: { tick, quantity, divisibility },
            tokens: [],
        },
    };
}

async function advance(ms) {
    await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

beforeEach(() => {
    vi.useFakeTimers();
    globalThis.jest = { advanceTimersByTime: (ms) => vi.advanceTimersByTime(ms) };
});

afterEach(() => {
    delete globalThis.jest;
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('Create order chain state', () => {
    it('nets the selected network fee only from native give availability', () => {
        expect(orderGiveAvailableBalance({ balance: '1', native: true, networkFee: '0.000015' }))
            .toBe('0.999985');
        expect(orderGiveAvailableBalance({ balance: '1', native: false, networkFee: '0.000015' }))
            .toBe('1');
        expect(orderGiveAvailableBalance({ balance: '0.00001', native: true, networkFee: '0.000015' }))
            .toBe('0');
    });

    it('scopes Get-first discovery when the posting chain is known', () => {
        expect(orderAssetSearchScoped('get', 'dogecoin-regtest')).toBe(true);
        expect(orderAssetSearchScoped('give', 'dogecoin-regtest')).toBe(false);
        expect(orderAssetSearchScoped('get', null)).toBe(false);
    });

    it('shows loading instead of a previous chain zero and reads only the new chain', async () => {
        const dogeRead = deferred();
        const messaging = {
            getWalletBalances: vi.fn((_walletId, _accountId, chainId) => {
                if (chainId === 'bitcoin-regtest') {
                    return Promise.resolve({
                        'bitcoin-regtest': [balanceEntry('btc-address', 'BTC', '0')],
                    });
                }
                return dogeRead.promise;
            }),
        };
        const { result, rerender } = renderHook(
            (props) => useOrderGiveBalance({ messaging, walletId: 'wallet-1', ...props }),
            {
                initialProps: {
                    chainId: 'bitcoin-regtest',
                    address: 'btc-address',
                    tick: 'BTC',
                },
            },
        );

        await advance(400);
        await waitFor(() => expect(result.current).toEqual({
            balance: '0', loading: false, unavailable: false,
        }));

        rerender({
            chainId: 'dogecoin-regtest',
            address: 'doge-address',
            tick: 'DOGE',
        });
        expect(result.current).toEqual({ balance: null, loading: true, unavailable: false });

        await advance(400);
        expect(messaging.getWalletBalances).toHaveBeenLastCalledWith(
            'wallet-1', undefined, 'dogecoin-regtest',
        );
        expect(result.current).toEqual({ balance: null, loading: true, unavailable: false });

        await act(async () => {
            dogeRead.resolve({
                'dogecoin-regtest': [balanceEntry('doge-address', 'DOGE', '400000000000')],
            });
            await dogeRead.promise;
        });
        await waitFor(() => expect(result.current).toEqual({
            balance: '4000', loading: false, unavailable: false,
        }));
    });

    it('does not turn a missing chain entry into a zero balance', async () => {
        const messaging = { getWalletBalances: vi.fn(async () => ({})) };
        const { result } = renderHook(() => useOrderGiveBalance({
            messaging,
            walletId: 'wallet-1',
            chainId: 'dogecoin-regtest',
            address: 'doge-address',
            tick: 'DOGE',
        }));

        await advance(400);
        await waitFor(() => expect(result.current).toEqual({
            balance: null, loading: false, unavailable: true,
        }));
    });
});
