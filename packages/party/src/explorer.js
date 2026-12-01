// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { counterpartyDescriptor } from '../../protocol-counterparty/src/descriptor.ts';
import { dogepartyDescriptor } from '../../protocol-dogeparty/src/descriptor.ts';

const PROTOCOL_EXPLORERS = Object.freeze({
    'bitcoin-mainnet': counterpartyDescriptor.networks.mainnet.explorer,
    'bitcoin-testnet': counterpartyDescriptor.networks.testnet4.explorer,
    'dogecoin-mainnet': dogepartyDescriptor.networks.mainnet.explorer,
    'dogecoin-testnet': dogepartyDescriptor.networks.testnet.explorer,
});

const NATIVE_EXPLORERS = Object.freeze({
    'bitcoin-mainnet': Object.freeze({
        chain: 'https://mempool.space',
        transaction: 'https://mempool.space/tx/{value}',
    }),
    'dogecoin-mainnet': Object.freeze({
        chain: 'https://blockchair.com/dogecoin',
        transaction: 'https://blockchair.com/dogecoin/transaction/{value}',
    }),
});

// Keep the Tokenscan page shapes carried by the retired PartyWallet repo.
const PROTOCOL_SEGMENTS = Object.freeze({
    transaction: 'tx',
    tx: 'tx',
    action: 'action',
    address: 'address',
    block: 'block',
    token: 'asset',
    asset: 'asset',
    dispenser: 'dispenser',
});

function safeBase(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    try {
        const url = new URL(value.trim());
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
        if (url.hostname === 'xchain.io' || url.hostname.endsWith('.xchain.io')) return null;
        return url.href.replace(/\/+$/, '');
    } catch {
        return null;
    }
}

/**
 * Build a PartyWallet explorer page without consulting upstream XChain hosts.
 * Protocol pages use descriptor explorers; plain native transactions use chain explorers.
 */
export function partyExplorerUrl({ chainId, kind, value, protocolData = true } = {}) {
    if (typeof chainId !== 'string' || typeof kind !== 'string') return null;
    if (kind !== 'chain' && value == null) return null;
    const identifier = kind === 'chain' ? '' : String(value).trim();
    if (kind !== 'chain' && !identifier) return null;

    if (!protocolData) {
        const template = NATIVE_EXPLORERS[chainId]?.[kind];
        if (!template) return null;
        const url = kind === 'chain'
            ? template
            : template.replace('{value}', encodeURIComponent(identifier));
        return safeBase(url);
    }

    const segment = PROTOCOL_SEGMENTS[kind];
    const base = safeBase(PROTOCOL_EXPLORERS[chainId]);
    if (!base) return null;
    if (kind === 'chain') return base;
    if (!segment) return null;
    return safeBase(`${base}/${segment}/${encodeURIComponent(identifier)}`);
}

