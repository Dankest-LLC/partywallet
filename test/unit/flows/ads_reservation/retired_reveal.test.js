// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md.

import { describe, expect, it, vi } from 'vitest';
import {
    reconcileAdsReservation,
} from '../../../../packages/core/src/flows/ads.js';
import { createDefaultSettings } from '../../../../packages/core/src/schemas/settings.js';

const NOW = 1_800_000_000_000;

function wallet(records) {
    let settings = {
        ...createDefaultSettings(),
        ads: {
            ...createDefaultSettings().ads,
            queued: '30',
            sendAt: '25',
            perTransaction: '0.05',
            reserved: {
                id: 'tx-a',
                fiat: '30',
                currency: 'USD',
                chainId: 'bitcoin-mainnet',
                pendingTxId: 'tx-a',
                at: NOW,
            },
        },
    };
    const vault = {
        pendingTxs: {
            get: vi.fn(async (id) => records.find((item) => item.id === id) || null),
        },
        settings: {
            get: vi.fn(async () => structuredClone(settings)),
            put: vi.fn(async (next) => { settings = structuredClone(next); }),
        },
    };
    return { vault, ads: () => settings.ads };
}

const retiredRecord = (adsCommit) => ({
    id: 'tx-a',
    chain: 'bitcoin',
    network: 'mainnet',
    status: 'broadcast',
    commitLanded: true,
    revealRetired: true,
    adsCommit,
});

describe('reconcileAdsReservation judges a claim whose owner may be gone', () => {
    it('releases a retired chunk reveal claim whose commit landed', async () => {
        const w = wallet([retiredRecord({ encoding: 'P2SH' })]);

        await reconcileAdsReservation({ vault: w.vault, now: NOW });

        expect(w.ads()).toMatchObject({ queued: '30', donated: '0', donationCount: 0 });
        expect(w.ads().reserved).toBeUndefined();
    });

    it.each([
        ['an envelope encoding', { encoding: 'TAPROOT' }],
        ['no encoding', {}],
    ])('settles a retired reveal claim with %s', async (_label, adsCommit) => {
        const w = wallet([retiredRecord(adsCommit)]);

        await reconcileAdsReservation({ vault: w.vault, now: NOW });

        expect(w.ads()).toMatchObject({ queued: '0', donated: '30', donationCount: 1 });
        expect(w.ads().reserved).toBeUndefined();
    });

    it.each([
        ['the retirement marker is absent', { ...retiredRecord({ encoding: 'P2WSH' }), revealRetired: undefined }],
        ['the record is an ordinary broadcast', {
            id: 'tx-a', chain: 'bitcoin', network: 'mainnet', status: 'broadcast',
            adsCommit: { encoding: 'P2SH' },
        }],
    ])('settles a chunk-encoded claim when %s', async (_label, record) => {
        const w = wallet([record]);

        await reconcileAdsReservation({ vault: w.vault, now: NOW });

        expect(w.ads()).toMatchObject({ queued: '0', donated: '30', donationCount: 1 });
        expect(w.ads().reserved).toBeUndefined();
    });
});
