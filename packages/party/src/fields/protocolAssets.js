// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { counterpartyDescriptor } from '../../../protocol-counterparty/src/descriptor.ts';
import { dogepartyDescriptor } from '../../../protocol-dogeparty/src/descriptor.ts';
import { protocolForChain } from './protocolFields.js';

const PROTOCOL_ASSET_BY_PROTOCOL = Object.freeze({
    [counterpartyDescriptor.id]: counterpartyDescriptor.protocolAsset,
    [dogepartyDescriptor.id]: dogepartyDescriptor.protocolAsset,
});

/** Return the protocol descriptor's fee asset for a PartyWallet chain. */
export function partyProtocolFeeTicker(chainId, fallback = 'XCHAIN') {
    return PROTOCOL_ASSET_BY_PROTOCOL[protocolForChain(chainId)] || fallback;
}
