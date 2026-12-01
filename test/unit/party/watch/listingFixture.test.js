// @vitest-environment node
// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Rebuild the Wear listing snapshot from the PartyWallet demo wallet through the core watch builders.
// (The shared test/fixtures/watch set is upstream's byte-pinned contract data and carries Litecoin.)

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildWatchSnapshot } from '../../../../packages/core/src/watch/buildWatchSnapshot.js';
import { explainMessage, validateMessage } from '../../../../packages/core/src/watch/contract/index.js';

const fixturePath = 'test/fixtures/party/watch-listing/snapshot-demo.json';
const NOW = 1_700_000_000_000;
const MINUTE = 60_000;

// Mirror the phone demo wallet (packages/party/src/demo) so watch and phone shots agree.
const rows = [
    { chainId: 'bitcoin-mainnet', tick: 'BTC', kind: 'native', displayName: 'Bitcoin', quantity: '12345678', pendingQuantity: '0', divisibility: 8, fiatRate: 95_000 },
    { chainId: 'dogecoin-mainnet', tick: 'DOGE', kind: 'native', displayName: 'Dogecoin', quantity: '1250000000000', pendingQuantity: '0', divisibility: 8, fiatRate: 0.18 },
    { chainId: 'bitcoin-mainnet', tick: 'XCP', kind: 'token', displayName: 'Counterparty', quantity: '10000000000', pendingQuantity: '0', divisibility: 8, fiatRate: 35 },
    { chainId: 'dogecoin-mainnet', tick: 'XDP', kind: 'token', displayName: 'Dogeparty', quantity: '25000000000', pendingQuantity: '0', divisibility: 8, fiatRate: null },
];

// Use the capture-mode demo addresses (DEMO_CAPTURE_MNEMONIC), as the phone Play shots show them.
const activeByChain = {
    'bitcoin-mainnet': { address: 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu', label: 'Demo Wallet' },
    'dogecoin-mainnet': { address: 'DBus3bamQjgJULBJtYXpEzDWQRwF5iwxgC', label: 'Demo Wallet' },
};

const inbox = [
    {
        id: 'notification:incoming-receipt:party-demo-xcp',
        family: 'incomingReceipts',
        kind: 'incoming-receipt',
        title: 'Payment received',
        body: '100 XCP received.',
        at: NOW - 4 * MINUTE,
        read: false,
    },
    {
        id: 'notification:tx-confirmed:party-demo-xdp',
        family: 'txConfirmations',
        kind: 'tx-confirmed',
        title: 'Send confirmed',
        body: '5 XDP sent.',
        at: NOW - 60 * MINUTE,
        read: false,
    },
];

function listingSnapshot() {
    return buildWatchSnapshot({
        rows,
        // Pin one token (Settings > Watch > Tokens: pinned) so the round face shows whole rows only.
        settings: {
            activeNetwork: 'mainnet',
            fiatCurrency: 'USD',
            watch: { enabled: true, showTotal: true, startIn: 'fiat', tokenMode: 'pinned' },
        },
        pinnedKeys: new Set(['bitcoin-mainnet:XCP']),
        session: 'unlocked',
        walletName: 'Demo Wallet',
        hidden: false,
        balancesAt: NOW,
        pricesAt: NOW,
        activeByChain,
        inbox,
    }, { now: NOW });
}

describe('PartyWallet Wear listing fixture', () => {
    it('conforms to the watch snapshot contract', () => {
        const snapshot = listingSnapshot();
        expect(validateMessage('snapshot', snapshot), JSON.stringify(explainMessage('snapshot', snapshot))).toBe(true);
    });

    it('shows only PartyWallet chains and assets', () => {
        const text = JSON.stringify(listingSnapshot());
        expect(text).not.toMatch(/xchain|litecoin|\bLTC\b|testnet|regtest/i);
        expect(listingSnapshot().rows.map((row) => row.tick)).toEqual(['XCP']);
        expect(listingSnapshot().totals.fiatText).toBe('$17,478.39');
    });

    it('rebuilds byte-identically', () => {
        const generated = `${JSON.stringify(listingSnapshot(), null, 2)}\n`;
        if (process.env.WATCH_FIXTURES_WRITE === '1') {
            mkdirSync(dirname(fixturePath), { recursive: true });
            writeFileSync(fixturePath, generated);
        }
        expect(generated).toBe(readFileSync(fixturePath, 'utf8'));
    });
});
