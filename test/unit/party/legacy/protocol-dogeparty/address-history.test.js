// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import {
    addressHistory,
    addressMempool,
} from '../../../../../packages/core/src/flows/balances.js';
import { normalizeHistoryRow } from '../../../../../packages/core/src/shared/utils/historyRow.js';
import { activityEntryLabel } from '../../../../../packages/core/src/shared/utils/homeListFilter.js';
import {
    createPartyHistoryMethods,
    mapDogepartyHistory,
} from '../../../../../packages/party/src/sdk/history.js';
import { partyExplorerUrl } from '../../../../../packages/party/src/explorer.js';

const fixture = JSON.parse(readFileSync('test/fixtures/dogeparty/query/replay.json', 'utf8'));

const ADDRESS = fixture.address;
const CHAIN_ID = 'dogecoin-mainnet';

function response(path) {
    return fixture.exchanges.find((exchange) => exchange.path === path)?.response;
}

function historySdk() {
    return createPartyHistoryMethods({
        getHistory: vi.fn(async () => ({
            address: ADDRESS,
            confirmed: response(`/api/history/${ADDRESS}`),
            mempool: response(`/api/mempool/${ADDRESS}`),
        })),
        getMempool: vi.fn(async () => response(`/api/mempool/${ADDRESS}`)),
    }, 'dogeparty');
}

function registryOver(sdk) {
    return { get: () => sdk };
}

describe('addressHistory over the PartyWallet Dogeparty adapter', () => {
    it('returns confirmed and mempool rows through their current wallet flows', async () => {
        const sdk = historySdk();
        const confirmed = await addressHistory({
            sdkRegistry: registryOver(sdk), chainId: CHAIN_ID, address: ADDRESS,
        });
        const mempool = await addressMempool({
            sdkRegistry: registryOver(sdk), chainId: CHAIN_ID, address: ADDRESS,
        });

        expect(confirmed.data).toHaveLength(1);
        expect(confirmed.data[0]).toMatchObject({ tx_hash: 'confirmed-fixture', confirmed: true });
        expect(mempool.data).toHaveLength(1);
        expect(mempool.data[0]).toMatchObject({ tx_hash: 'mempool-fixture', action: 'ORDER' });
        expect(confirmed.total).toBe(1);
    });

    it('keeps every original field on the confirmed row', async () => {
        const result = await addressHistory({
            sdkRegistry: registryOver(historySdk()), chainId: CHAIN_ID, address: ADDRESS,
        });
        expect(result.data[0]).toMatchObject({
            tx_type: 'send',
            asset: 'XDP',
            quantity: '1.00000000',
            timestamp: 1790283000,
        });
    });

    it('labels and links the confirmed row with current PartyWallet helpers', async () => {
        const result = await addressHistory({
            sdkRegistry: registryOver(historySdk()), chainId: CHAIN_ID, address: ADDRESS,
        });
        const entry = normalizeHistoryRow(result.data[0], { chainId: CHAIN_ID, address: ADDRESS });
        expect(activityEntryLabel(entry, new Set([ADDRESS]))).toBe('Transfer');
        expect(partyExplorerUrl({
            chainId: CHAIN_ID,
            kind: 'transaction',
            value: entry.txHash,
        })).toBe('https://dogeparty.tokenscan.io/tx/confirmed-fixture');
    });
});

describe('mapDogepartyHistory', () => {
    it('keeps a row and maps its current action', () => {
        const rows = mapDogepartyHistory({
            data: [{ tx_hash: 'a', tx_type: 'send', action: 'CREDIT' }],
        }, ADDRESS);
        expect(rows[0]).toMatchObject({ tx_hash: 'a', action: 'TRANSFER', confirmed: true });
    });

    it('normalizes spaces and dashes in tx_type', () => {
        const rows = mapDogepartyHistory({
            data: [
                { tx_hash: 'a', tx_type: 'enhanced-send' },
                { tx_hash: 'b', tx_type: 'reset issuance' },
            ],
        }, ADDRESS);
        expect(rows.map((row) => row.action)).toEqual(['TRANSFER', 'RESET_ISSUANCE']);
    });

    it('returns no rows for a response without row lists', () => {
        expect(mapDogepartyHistory({ address: ADDRESS }, ADDRESS)).toEqual([]);
        expect(mapDogepartyHistory(null, ADDRESS)).toEqual([]);
    });
});
