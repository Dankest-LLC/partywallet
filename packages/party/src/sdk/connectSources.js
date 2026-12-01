// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { counterpartyDescriptor } from '../../../protocol-counterparty/src/descriptor.ts';
import { dogepartyDescriptor } from '../../../protocol-dogeparty/src/descriptor.ts';

function origin(value) {
    return new URL(value).origin;
}

const counterpartyNetworks = Object.values(counterpartyDescriptor.networks);
const dogepartyNetworks = Object.values(dogepartyDescriptor.networks);

export const PARTY_CONNECT_SOURCES = Object.freeze([...new Set([
    ...counterpartyNetworks.flatMap((network) => network.defaultServers.map(origin)),
    ...counterpartyNetworks.map((network) => origin(network.explorer)),
    ...dogepartyNetworks.flatMap((network) => network.defaultServers.map(origin)),
    ...dogepartyNetworks.map((network) => origin(network.explorer)),
    ...dogepartyDescriptor.nativeBalanceSources.map((source) => origin(source.baseUrl)),
])]);

export function isXChainOrigin(value) {
    try {
        const hostname = new URL(value).hostname.toLowerCase();
        return hostname === 'xchain.io' || hostname.endsWith('.xchain.io');
    } catch {
        return false;
    }
}
