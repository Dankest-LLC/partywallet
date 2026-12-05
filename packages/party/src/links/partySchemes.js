// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

export const PARTY_APP_SCHEME = 'partywallet';
export const PARTY_WEB_LINK_ORIGIN = 'https://partywallet.io';
export const PARTY_WEB_LINK_PATH = '/wallet/link/';
export const PARTY_WALLET_LINK_ORIGIN = 'https://wallet.partywallet.io';
export const PARTY_WALLET_LINK_PATH = '/link/';

export const PARTY_ALWAYS_CLAIMED = Object.freeze([
    PARTY_APP_SCHEME,
    'counterparty',
    'dogeparty',
    'freewallet',
    'dogewallet',
]);

export const PARTY_PAYMENT_SCHEMES = Object.freeze([
    'bitcoin',
    'dogecoin',
]);

/** Translate PartyWallet links at the boundary of an upstream xchain parser. */
export function toUpstreamXchainLink(value) {
    if (typeof value !== 'string') return value;
    const prefix = `${PARTY_APP_SCHEME}:`;
    return value.slice(0, prefix.length).toLowerCase() === prefix
        ? `xchain:${value.slice(prefix.length)}`
        : value;
}
