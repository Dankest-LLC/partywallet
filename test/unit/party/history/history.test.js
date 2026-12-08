// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
    createPartyHistoryMethods,
    mapCounterpartyHistory,
    mapDogepartyHistory,
} from '../../../../packages/party/src/sdk/history.js';
import {
    normalizeHistoryRow,
    recentActivityEntries,
} from '../../../../packages/core/src/shared/utils/historyRow.js';
import {
    applyHistoryFilters,
    classifyEntryAction,
    classifyEntryStatus,
} from '../../../../packages/core/src/shared/utils/historyFilter.js';
import { mempoolRowToEntry } from '../../../../packages/core/src/shared/utils/pendingHistory.js';
import { activityRowAmount, activityRowTick } from '../../../../packages/core/src/shared/utils/activityAmount.js';
import { activityEntryLabel } from '../../../../packages/core/src/shared/utils/homeListFilter.js';
import { detailActionLabel } from '../../../../packages/core/src/shared/routes/HistoryDetailCard.jsx';

const counterpartyPage1 = JSON.parse(readFileSync(
    'test/fixtures/counterparty/query/history-page-1.json',
    'utf8',
));
const counterpartyPage2 = JSON.parse(readFileSync(
    'test/fixtures/counterparty/query/history-page-2.json',
    'utf8',
));
const counterpartyMempool = JSON.parse(readFileSync(
    'test/fixtures/counterparty/query/mempool.json',
    'utf8',
));
const dogepartyReplay = JSON.parse(readFileSync(
    'test/fixtures/dogeparty/query/replay.json',
    'utf8',
));

const BTC_ADDRESS = 'bc1qwallet1';

function dogepartyResponse(path) {
    return dogepartyReplay.exchanges.find((exchange) => exchange.path === path)?.response;
}

function entryOf(row, chainId, address) {
    return normalizeHistoryRow(row, { chainId, address });
}

describe('PartyWallet protocol history', () => {
    it('follows Counterparty cursors and pages rows through upstream builders', async () => {
        const query = {
            getHistory: vi.fn(async () => counterpartyPage1),
            getHistoryPage: vi.fn(async () => counterpartyPage2),
            getMempool: vi.fn(async () => counterpartyMempool),
        };
        const history = createPartyHistoryMethods(query, 'counterparty');

        const first = await history.getHistory(BTC_ADDRESS, { page: 1, limit: 1 });
        const second = await history.getHistory(BTC_ADDRESS, { page: 2, limit: 1 });
        const sent = entryOf(first.data[0], 'bitcoin-mainnet', BTC_ADDRESS);
        const received = entryOf(second.data[0], 'bitcoin-mainnet', BTC_ADDRESS);
        const own = new Set([BTC_ADDRESS]);

        expect(first.total).toBe(2);
        expect(second.total).toBe(2);
        expect(query.getHistoryPage).toHaveBeenCalledWith(expect.objectContaining({ cursor: 90 }));
        expect(sent).toEqual(expect.objectContaining({ action: 'SEND', actionIndex: '91' }));
        expect(activityEntryLabel(sent, own)).toBe('Send');
        expect(detailActionLabel(sent, 'out')).toBe('Send');
        expect(activityRowTick(sent)).toBe('XCP');
        expect(activityRowAmount(sent)).toBe('1');
        expect(classifyEntryAction(received, own)).toBe('receive');
        expect(activityEntryLabel(received, own)).toBe('Receive');
        expect(classifyEntryStatus(received)).toBe('confirmed');
    });

    it('maps Counterparty mempool rows into the upstream pending detail shape', async () => {
        const history = createPartyHistoryMethods({
            getHistory: vi.fn(),
            getMempool: vi.fn(async () => counterpartyMempool),
        }, 'counterparty');

        const response = await history.getUnconfirmed(BTC_ADDRESS);
        const pending = mempoolRowToEntry({
            chainId: 'bitcoin-mainnet',
            address: BTC_ADDRESS,
            row: response.data[0],
            ownAddresses: new Set([BTC_ADDRESS]),
            observedAtMs: 1_800_000_000_000,
        });

        expect(pending).toEqual(expect.objectContaining({ action: 'SEND', blockIndex: 0 }));
        expect(pending.raw.party_protocol).toBe('counterparty');
        expect(pending.pending.data).toBe('SEND|0|XCP|0.5|bc1qwallet2|');
        expect(classifyEntryStatus(pending)).toBe('pending');
    });

    it('separates recorded Dogeparty confirmed and mempool rows', async () => {
        const address = dogepartyReplay.address;
        const confirmed = dogepartyResponse(`/api/history/${address}`);
        const mempool = dogepartyResponse(`/api/mempool/${address}`);
        const history = createPartyHistoryMethods({
            getHistory: vi.fn(async () => ({ address, confirmed, mempool, data: [] })),
            getMempool: vi.fn(async () => mempool),
        }, 'dogeparty');

        const response = await history.getHistory(address);
        const entry = entryOf(response.data[0], 'dogecoin-mainnet', address);
        const pendingResponse = await history.getUnconfirmed(address);
        const pending = mempoolRowToEntry({
            chainId: 'dogecoin-mainnet',
            address,
            row: pendingResponse.data[0],
            ownAddresses: new Set([address]),
            observedAtMs: 1_800_000_000_000,
        });

        expect(entry).toEqual(expect.objectContaining({
            action: 'TRANSFER',
            blockIndex: 0,
            txHash: 'confirmed-fixture',
        }));
        expect(entry.raw).toEqual(expect.objectContaining({
            confirmed: true,
            party_protocol: 'dogeparty',
            synthetic_action_index: true,
        }));
        expect(classifyEntryStatus(entry)).toBe('confirmed');
        expect(applyHistoryFilters([entry], {
            dateFromMs: entry.timestamp * 1000 - 1_000,
            dateToMs: entry.timestamp * 1000 + 1_000,
        })).toEqual([entry]);
        expect(activityRowTick(entry)).toBe('XDP');
        expect(activityEntryLabel(entry, new Set([address]))).toBe('Transfer');
        expect(detailActionLabel(entry, null)).toBe('Transfer');
        expect(pending).toEqual(expect.objectContaining({ action: 'ORDER', blockIndex: 0 }));
    });

    it.each([
        ['ISSUANCE', 'ISSUE', 'issue'],
        ['OPEN_ORDER', 'ORDER', 'order'],
        ['OPEN_DISPENSER', 'DISPENSER', 'dispenser'],
        ['DISPENSE', 'DISPENSE', 'dispense'],
    ])('maps %s lifecycle events for upstream filters', (event, action, kind) => {
        const [row] = mapCounterpartyHistory({ result: [{
            event_index: 7,
            event,
            tx_hash: `fixture-${event}`,
            block_index: 900000,
            params: { source: BTC_ADDRESS, asset: 'RAREPEPE', quantity: 1 },
        }] }, BTC_ADDRESS);
        const entry = entryOf(row, 'bitcoin-mainnet', BTC_ADDRESS);

        expect(entry.action).toBe(action);
        expect(classifyEntryAction(entry, new Set([BTC_ADDRESS]))).toBe(kind);
    });

    it.each([
        ['in', 'receive'],
        ['out', 'send'],
    ])('preserves Dogeparty node %s direction', (direction, kind) => {
        const address = dogepartyReplay.address;
        const [row] = mapDogepartyHistory({ data: [{
            tx_hash: `node-${direction}`,
            tx_type: 'send',
            asset: 'XDP',
            quantity: '2.50000000',
            block_index: 120,
            direction,
        }] }, address);
        const entry = entryOf(row, 'dogecoin-mainnet', address);

        expect(classifyEntryAction(entry, new Set([address.toLowerCase()]))).toBe(kind);
    });

    it('interleaves confirmed Dogeparty and Bitcoin rows by block time', () => {
        const address = dogepartyReplay.address;
        const dogeparty = mapDogepartyHistory({ data: [
            {
                tx_hash: 'doge-newer',
                tx_type: 'send',
                block_index: 5_000_000,
                timestamp: 300,
                direction: 'in',
            },
            {
                tx_hash: 'doge-older',
                tx_type: 'send',
                block_index: 4_999_999,
                timestamp: 100,
                direction: 'in',
            },
        ] }, address).map((row) => entryOf(row, 'dogecoin-mainnet', address));
        const bitcoin = [
            { action_index: 2, action: 'SEND', block_index: 900_002, timestamp: 400, tx_hash: 'btc-newest' },
            { action_index: 1, action: 'SEND', block_index: 900_001, timestamp: 200, tx_hash: 'btc-middle' },
        ].map((row) => entryOf(row, 'bitcoin-mainnet', BTC_ADDRESS));

        expect(recentActivityEntries([...dogeparty, ...bitcoin]).map((row) => row.txHash)).toEqual([
            'btc-newest',
            'doge-newer',
            'btc-middle',
            'doge-older',
        ]);
    });

    it('maps native BTC payment events when Counterparty provides them', () => {
        const [row] = mapCounterpartyHistory({ result: [{
            event_index: 8,
            event: 'BTC_PAY',
            tx_hash: 'fixture-btc-pay',
            block_index: 900001,
            params: { source: BTC_ADDRESS, destination: 'bc1qwallet2', btc_amount: 25000 },
        }] }, BTC_ADDRESS);
        const entry = entryOf(row, 'bitcoin-mainnet', BTC_ADDRESS);

        expect(activityRowTick(entry)).toBe('BTC');
        expect(activityRowAmount(entry)).toBe('0.00025');
        expect(classifyEntryAction(entry, new Set([BTC_ADDRESS]))).toBe('send');
    });
});
