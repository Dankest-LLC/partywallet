// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { protocolForChain } from './protocolFields.js';

export const DESCRIPTION_LOCKED_ISSUANCE_REASON =
    'Counterparty does not allow this action after the token description is locked.';

/** Explain Counterparty's refusal of every issuance after a description lock. */
export function descriptionLockedIssuanceReason(chainId, tokenInfo) {
    const locked = tokenInfo?.locks?.description === true
        || tokenInfo?.locks?.description === 1
        || tokenInfo?.description_locked === true
        || tokenInfo?.description_locked === 1;
    return protocolForChain(chainId) === 'counterparty' && locked
        ? DESCRIPTION_LOCKED_ISSUANCE_REASON
        : null;
}
