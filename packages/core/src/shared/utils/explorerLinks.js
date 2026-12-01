// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { defaultRegistry } from '../../registry/index.js';
import { explorerCoinCode } from '../../registry/coinTicker.js';
import { endpointOverridesFromSettings, joinEndpoint } from '../../sdk/SDKRegistry.js';
import { safeHttpUrl } from './externalUrl.js';
// PartyWallet fork seam: Route public pages through protocol and native chain explorers.
import { partyExplorerUrl } from '../../../../party/src/explorer.js';

const ROUTE_SEGMENTS = Object.freeze({
    transaction: 'tx',
    action: 'action',
    address: 'address',
    block: 'block',
    token: 'token',
    dispenser: 'dispenser',
});

/**
 * Returns the explorer origin configured for one chain. The Settings record
 * follows the same override rules as SDKRegistry so reads and browser links
 * always reach the same operator-selected explorer.
 */
function explorerBaseUrl(chainId, settings, chainRegistry = defaultRegistry()) {
    const descriptor = chainRegistry?.get?.(chainId);
    if (!descriptor) return null;
    const override = endpointOverridesFromSettings(settings, chainRegistry)[chainId]?.explorerUrl;
    const base = override || joinEndpoint(descriptor.explorer);
    const safeBase = safeHttpUrl(base);
    return safeBase ? safeBase.replace(/\/+$/, '') : null;
}

/**
 * Builds a public XChain Explorer page URL for one chain-scoped value.
 * Identifiers are encoded as one path segment so token names and custom
 * address formats cannot change the route shape.
 */
export function explorerPageUrl({
    chainId,
    kind,
    value,
    settings = null,
    chainRegistry = defaultRegistry(),
    protocolData = true,
}) {
    // PartyWallet fork seam: Ignore upstream endpoints and use the fork URL policy.
    return partyExplorerUrl({ chainId, kind, value, protocolData });
}

/**
 * The explorer's page for one chain as a whole, for a native coin,
 * which has no token page of its own.
 */
export function explorerChainUrl({ chainId, settings = null, chainRegistry = defaultRegistry() }) {
    // PartyWallet fork seam: Native asset pages use the chain explorer home.
    return partyExplorerUrl({ chainId, kind: 'chain', protocolData: false });
}
