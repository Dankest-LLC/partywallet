// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

const PROTOCOL_BADGE_URLS = Object.freeze({
    'bitcoin-mainnet': new URL('../../../core/src/branding/images/counterparty-mainnet-icon-20.png', import.meta.url).href,
    'bitcoin-testnet': new URL('../../../core/src/branding/images/counterparty-testnet-icon-20.png', import.meta.url).href,
    'bitcoin-regtest': new URL('../../../core/src/branding/images/counterparty-regtest-icon-20.png', import.meta.url).href,
    'dogecoin-mainnet': new URL('../../../core/src/branding/images/dogeparty-mainnet-icon-20.png', import.meta.url).href,
    'dogecoin-testnet': new URL('../../../core/src/branding/images/dogeparty-testnet-icon-20.png', import.meta.url).href,
    'dogecoin-regtest': new URL('../../../core/src/branding/images/dogeparty-regtest-icon-20.png', import.meta.url).href,
});

export function partyProtocolBadgeUrl(chainId, isNative = false) {
    if (isNative) return null;
    return PROTOCOL_BADGE_URLS[chainId] || null;
}
