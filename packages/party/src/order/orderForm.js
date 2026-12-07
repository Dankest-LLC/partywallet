// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { useEffect, useState } from 'react';
import { decoder as decoderLib } from '@xchain-wallet/core';
import { tickAmountOf } from '../../../core/src/shared/utils/walletBalanceShape.js';
import {
    compareDecimalStrings,
    subtractDecimalStrings,
} from '../../../core/src/shared/utils/amountFormat.js';

/** Available give balance, reserving the selected posting fee when the give asset is native. */
export function orderGiveAvailableBalance({ balance, native, networkFee }) {
    if (balance === null || balance === undefined) return null;
    const held = String(balance).trim();
    if (!native || !networkFee) return held;
    const available = subtractDecimalStrings(held, String(networkFee).trim());
    if (available === null) return held;
    return compareDecimalStrings(available, '0') === -1 ? '0' : available;
}

/** Keep Get discovery on the posting chain as soon as the form knows it. */
export function orderAssetSearchScoped(side, chainId) {
    return side === 'get' && Boolean(chainId);
}

function balanceReadKey({ walletId, accountId, chainId, address, tick }) {
    const tickUpper = String(tick || '').trim().toUpperCase();
    if (!walletId || !chainId || !address || !tickUpper) return null;
    return [walletId, accountId || '', chainId, address, tickUpper].join('\0');
}

/** Read the Create order funding balance without exposing another chain's state. */
export function useOrderGiveBalance({ messaging, walletId, accountId, chainId, address, tick }) {
    const tickUpper = String(tick || '').trim().toUpperCase();
    const key = balanceReadKey({ walletId, accountId, chainId, address, tick: tickUpper });
    const [state, setState] = useState({ key: null, balance: null, loading: false, unavailable: false });

    useEffect(() => {
        if (!key) {
            setState({ key: null, balance: null, loading: false, unavailable: false });
            return undefined;
        }
        setState({ key, balance: null, loading: true, unavailable: false });
        if (typeof messaging?.getWalletBalances !== 'function') {
            setState({ key, balance: null, loading: false, unavailable: true });
            return undefined;
        }
        let cancelled = false;
        // Balance validation gates composition, so begin the cached wallet read as soon as the asset changes.
        messaging.getWalletBalances(walletId, accountId, chainId)
            .then((byChain) => {
                if (cancelled) return;
                const entries = Array.isArray(byChain?.[chainId]) ? byChain[chainId] : null;
                const entry = entries?.find((candidate) => candidate?.address === address);
                if (!entry) {
                    setState({ key, balance: null, loading: false, unavailable: true });
                    return;
                }
                const rows = decoderLib.balancesFromSdk(entry.balances) || [];
                const match = rows.find((row) => String(row.tick).toUpperCase() === tickUpper);
                const balance = tickAmountOf(entry, match);
                setState({
                    key,
                    balance,
                    loading: false,
                    unavailable: balance === null,
                });
            })
            .catch(() => {
                if (!cancelled) setState({ key, balance: null, loading: false, unavailable: true });
            });
        return () => {
            cancelled = true;
        };
    }, [messaging, walletId, accountId, chainId, address, tickUpper, key]);

    if (!key) return { balance: null, loading: false, unavailable: false };
    if (state.key !== key) return { balance: null, loading: true, unavailable: false };
    return { balance: state.balance, loading: state.loading, unavailable: state.unavailable };
}
