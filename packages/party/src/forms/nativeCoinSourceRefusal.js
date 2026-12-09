// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { useEffect, useMemo, useState } from 'react';
import { decoder as decoderLib } from '@xchain-wallet/core';
import '../../../core/src/i18n/locales/en/screens/g11.js';
import { t } from '../../../core/src/i18n/index.js';
import { signingAddressesByChain } from '../../../core/src/shared/addressSelection.js';
import { compareDecimalStrings } from '../../../core/src/shared/utils/amountFormat.js';

function nativeHolding(sdkShape, tickUpper) {
    if (!sdkShape || typeof sdkShape !== 'object' || Array.isArray(sdkShape)) return null;
    if (Array.isArray(sdkShape.unavailable) && sdkShape.unavailable.includes('native')) return null;
    const balance = (decoderLib.balancesFromSdk(sdkShape) || [])
        .find((row) => String(row.tick || '').toUpperCase() === tickUpper);
    if (!balance) return false;
    const held = compareDecimalStrings(String(balance.amount || '0'), '0');
    return held === null ? null : held > 0;
}

/** Read whether a form source can pay its native network fee. */
export function useNativeCoinSourceRefusal({
    messaging,
    chainId,
    fromAddress,
    addressesByChain,
    walletMode = null,
    nativeTicker,
    disabled = false,
}) {
    const tickUpper = String(nativeTicker || '').trim().toUpperCase();
    const otherAddresses = useMemo(() => {
        if (!chainId || !fromAddress || !addressesByChain) return [];
        const signingAddresses = signingAddressesByChain(addressesByChain, walletMode);
        return Array.from(new Set((signingAddresses[chainId] || [])
            .map((address) => address?.address)
            .filter((address) => address && address !== fromAddress.address)));
    }, [addressesByChain, chainId, fromAddress, walletMode]);
    const scope = !disabled && chainId && fromAddress?.address && tickUpper
        ? [chainId, fromAddress.address, tickUpper, ...otherAddresses].join('\0')
        : null;
    const [state, setState] = useState({ scope: null, refusal: null });

    useEffect(() => {
        if (!scope || typeof messaging?.getAddressBalances !== 'function') {
            setState({ scope: null, refusal: null });
            return undefined;
        }
        let cancelled = false;
        setState({ scope, refusal: null });
        Promise.resolve()
            .then(() => messaging.getAddressBalances(chainId, fromAddress.address))
            .then(async (sourceShape) => {
                const sourceHolding = nativeHolding(sourceShape, tickUpper);
                if (sourceHolding === null || sourceHolding) return null;
                if (otherAddresses.length === 0) return 'wallet-empty';
                const otherShapes = await Promise.all(otherAddresses.map((address) => (
                    messaging.getAddressBalances(chainId, address)
                )));
                let readUnavailable = false;
                const anotherHoldsNative = otherShapes.some((shape) => {
                    const holding = nativeHolding(shape, tickUpper);
                    if (holding === null) readUnavailable = true;
                    return holding === true;
                });
                if (anotherHoldsNative) return 'source-empty';
                return readUnavailable ? null : 'wallet-empty';
            })
            .then((refusal) => {
                if (!cancelled) setState({ scope, refusal });
            })
            .catch(() => {
                if (!cancelled) setState({ scope, refusal: null });
            });
        return () => { cancelled = true; };
    }, [scope, messaging, chainId, fromAddress, otherAddresses, tickUpper]);

    if (!scope || state.scope !== scope) return null;
    if (state.refusal === 'wallet-empty') {
        return t('screen.send.noFunds', undefined, 'This wallet has no funds to send yet. Open Receive to add funds first.');
    }
    if (state.refusal === 'source-empty') {
        return t('screen.send.sourceHasNoAsset', { tick: tickUpper }, 'This address holds no {tick}. A send spends from one address, not from the whole wallet, so pick the address that holds it in the From field above.');
    }
    return null;
}
