// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import {
    dogepartyToWalletAddress,
    walletToDogepartyAddress,
} from '../../../protocol-dogeparty/src/addressVersion.ts';

/** @param {string} value @param {{ protocol?: string, networkKind?: string }} config */
export function walletToProtocolAddress(value, config) {
    if (config?.protocol !== 'dogeparty') return value;
    return walletToDogepartyAddress(value, config.networkKind);
}

/** @param {string} value @param {{ protocol?: string, networkKind?: string }} config */
export function protocolToWalletAddress(value, config) {
    if (config?.protocol !== 'dogeparty') return value;
    return dogepartyToWalletAddress(value, config.networkKind);
}
