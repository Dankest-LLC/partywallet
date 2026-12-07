// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { protocolForChain } from '../fields/protocolFields.js';

/** Return whether a Dogeparty order's native leg is below one DOGE. */
export function dogepartyOrderMinimumViolated({ chainId, tick1, tick2, size, total }) {
    if (protocolForChain(chainId) !== 'dogeparty') return false;
    const nativeAmount = String(tick1).trim().toUpperCase() === 'DOGE'
        ? size
        : (String(tick2).trim().toUpperCase() === 'DOGE' ? total : null);
    if (nativeAmount === null) return false;
    const match = /^(\d+)(?:\.\d+)?$/.exec(String(nativeAmount).trim());
    return Boolean(match) && BigInt(match[1]) < 1n;
}
