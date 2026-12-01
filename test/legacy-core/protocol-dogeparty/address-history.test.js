// Copyright © 2025–2026 Dankest, LLC
// Part of PartyWallet by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of PartyWallet. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md.

// A Dogecoin chain's SDK is the Dogeparty query client, whose history response
// carries `data`, `confirmed` and `mempool` and no `result`. These tests run
// addressHistory over a real client whose fetch replays the recorded fixture,
// then read the rows the way the History screens do.

import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { addressHistory } from '../../../packages/core/src/flows/balances.js';
import { dogepartyHistoryRows } from '../../../packages/core/src/flows/_dogepartyHistoryRows.js';
import {
    historyExplorerUrl,
    historyFamily,
    historyLabel,
} from '../../../packages/core/src/shared/screens/history/historyModel.js';
import { DogepartyQueryClient } from '../../../packages/protocol-dogeparty/src/query.ts';

const fixture = JSON.parse(readFileSync('test/fixtures/dogeparty/query/replay.json', 'utf8'));

const ADDRESS = fixture.address;
const CHAIN_ID = 'dogecoin-mainnet';
const EXPLORER = 'https://explorer.example';

function replayFetch() {
    return async (input, init) => {
        const url = new URL(typeof input === 'string' ? input : input.url);
        const method = init?.method ?? 'GET';
        const exchange = fixture.exchanges.find(
            (e) => e.method === method && e.path === url.pathname && e.response !== undefined,
        );
        const status = exchange ? 200 : 404;
        return new Response(JSON.stringify(exchange ? exchange.response : { error: 'no replay' }), {
            status,
            headers: { 'content-type': 'application/json' },
        });
    };
}

function history() {
    const client = new DogepartyQueryClient({ explorerUrls: [EXPLORER], fetch: replayFetch() });
    return addressHistory({ sdkRegistry: { get: () => client }, chainId: CHAIN_ID, address: ADDRESS });
}

describe('addressHistory over the Dogeparty query client', () => {
    it('returns the mempool row and the confirmed row with their kind and status', async () => {
        const result = await history();
        expect(result.result).toHaveLength(2);
        expect(result.result[0]).toMatchObject({ tx_hash: 'mempool-fixture', event: 'ORDER', confirmed: false });
        expect(result.result[1]).toMatchObject({ tx_hash: 'confirmed-fixture', event: 'SEND', confirmed: true });
        expect(result.result_count).toBe(2);
        expect(result.next_cursor).toBeNull();
    });

    it('keeps every original field on each row', async () => {
        const { result } = await history();
        expect(result[1]).toMatchObject({
            tx_type: 'send',
            asset: 'XDP',
            quantity: '1.00000000',
            timestamp: 1790283000,
        });
    });

    it('labels and links the confirmed row', async () => {
        const { result } = await history();
        const row = result.find((r) => r.tx_hash === 'confirmed-fixture');
        expect(historyLabel(row)).toBe('Send');
        expect(historyFamily(row)).toBe('send');
        expect(historyExplorerUrl({ ...row, chainId: CHAIN_ID })).toBe(
            'https://dogeparty.tokenscan.io/tx/confirmed-fixture',
        );
    });
});

describe('dogepartyHistoryRows', () => {
    it('keeps an event a row already carries', () => {
        const rows = dogepartyHistoryRows({
            confirmed: { data: [{ tx_hash: 'a', tx_type: 'send', event: 'CREDIT' }] },
            mempool: [],
        });
        expect(rows).toEqual([{ tx_hash: 'a', tx_type: 'send', event: 'CREDIT', confirmed: true }]);
    });

    it('turns spaces and dashes in tx_type into underscores', () => {
        const rows = dogepartyHistoryRows({
            confirmed: { data: [{ tx_hash: 'a', tx_type: 'enhanced-send' }, { tx_hash: 'b', tx_type: 'reset issuance' }] },
        });
        expect(rows.map((r) => r.event)).toEqual(['ENHANCED_SEND', 'RESET_ISSUANCE']);
    });

    it('returns no rows for a response without row lists', () => {
        expect(dogepartyHistoryRows({ address: ADDRESS })).toEqual([]);
        expect(dogepartyHistoryRows(null)).toEqual([]);
    });
});
