// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { partyExplorerUrl } from '../explorer.js';

const UPSTREAM_LINK_RE = /https?:\/\/[^\s"'<>]*xchain[^\s"'<>]*/gi;

function partyDemoValue(value, assetUrl) {
    if (Array.isArray(value)) return value.map((item) => partyDemoValue(item, assetUrl));
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [
            key,
            partyDemoValue(item, assetUrl),
        ]));
    }
    if (typeof value !== 'string') return value;
    return value
        .replaceAll('whose conventions XChain extends', 'supported by PartyWallet')
        .replace(UPSTREAM_LINK_RE, assetUrl)
        .replaceAll('XChain', 'PartyWallet');
}

/** Brand bundled demo metadata and route its upstream links to Tokenscan. */
export function partyDemoTokenInfoMap(upstreamMap) {
    return Object.fromEntries(Object.entries(upstreamMap).map(([tick, metadata]) => {
        const assetUrl = partyExplorerUrl({
            chainId: tick === 'DOGINAL' ? 'dogecoin-mainnet' : 'bitcoin-mainnet',
            kind: 'asset',
            value: tick,
        });
        return [tick, partyDemoValue(metadata, assetUrl)];
    }));
}
