// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import { historyActionTypeOptions } from '../../../../packages/core/src/shared/routes/History.jsx';
import {
    applyHistoryFilters,
    classifyEntryAction,
    classifyEntryDetailAction,
} from '../../../../packages/core/src/shared/utils/historyFilter.js';
import { normalizeHistoryRow } from '../../../../packages/core/src/shared/utils/historyRow.js';
import {
    mapCounterpartyHistory,
    mapDogepartyHistory,
} from '../../../../packages/party/src/sdk/history.js';

const BTC_ADDRESS = 'bc1qhistorytypes';
const DOGE_ADDRESS = 'nhistorytypes';

function optionIds(chainIds) {
    return historyActionTypeOptions(chainIds).map((option) => option.id);
}

function counterpartyEntry(event) {
    const [row] = mapCounterpartyHistory({ result: [{
        event_index: 1,
        event,
        tx_hash: `fixture-${event}`,
        block_index: 900000,
        params: { source: BTC_ADDRESS },
    }] }, BTC_ADDRESS);
    return normalizeHistoryRow(row, {
        chainId: 'bitcoin-mainnet',
        address: BTC_ADDRESS,
    });
}

describe('PartyWallet history action types', () => {
    it('replaces inherited XChain-only options with Counterparty detail types', () => {
        const options = historyActionTypeOptions(['bitcoin-mainnet']);

        expect(options).toEqual(expect.arrayContaining([
            { id: 'btcpay', label: 'BTCpay' },
            { id: 'cancel', label: 'Cancel' },
            { id: 'burn', label: 'Burn' },
            { id: 'fairminter', label: 'Fairminter' },
            { id: 'fairmint', label: 'Fair mint' },
            { id: 'attach', label: 'Attach' },
            { id: 'detach', label: 'Detach' },
        ]));
        expect(optionIds(['bitcoin-mainnet'])).not.toEqual(expect.arrayContaining([
            'swap', 'message', 'link', 'crosschain', 'dogepay',
        ]));
    });

    it('shows only Dogeparty-supported detail types for a Dogecoin history', () => {
        expect(optionIds(['dogecoin-mainnet'])).toEqual(expect.arrayContaining([
            'send', 'receive', 'issue', 'dogepay', 'cancel', 'burn',
        ]));
        expect(optionIds(['dogecoin-mainnet'])).not.toEqual(expect.arrayContaining([
            'swap', 'message', 'link', 'crosschain', 'btcpay',
            'fairminter', 'fairmint', 'attach', 'detach',
        ]));
    });

    it('unions mixed protocol options without duplicating shared types', () => {
        const ids = optionIds(['bitcoin-mainnet', 'dogecoin-mainnet']);

        expect(ids).toEqual(expect.arrayContaining(['btcpay', 'dogepay', 'cancel', 'burn']));
        expect(ids.filter((id) => id === 'cancel')).toHaveLength(1);
        expect(ids.filter((id) => id === 'burn')).toHaveLength(1);
    });

    it.each([
        ['BTC_PAY', 'btcpay', 'send'],
        ['CANCEL_ORDER', 'cancel', 'order'],
        ['BURN', 'burn', 'destroy'],
        ['NEW_FAIRMINTER', 'fairminter', 'other'],
        ['NEW_FAIRMINT', 'fairmint', 'other'],
        ['ATTACH_TO_UTXO', 'attach', 'other'],
        ['DETACH_FROM_UTXO', 'detach', 'other'],
    ])('matches %s as the %s detail while retaining its %s bucket', (event, detail, broad) => {
        const entry = counterpartyEntry(event);
        const addresses = new Set([BTC_ADDRESS]);

        expect(classifyEntryDetailAction(entry)).toBe(detail);
        expect(classifyEntryAction(entry, addresses)).toBe(broad);
        expect(applyHistoryFilters([entry], {
            actionTypes: new Set([detail]),
            walletAddresses: addresses,
        })).toEqual([entry]);
    });

    it('matches DOGEpay node rows through the Dogeparty detail type', () => {
        const [row] = mapDogepartyHistory({ data: [{
            action_index: 2,
            tx_type: 'doge-pay',
            tx_hash: 'fixture-dogepay',
            block_index: 100,
            source: DOGE_ADDRESS,
        }] }, DOGE_ADDRESS);
        const entry = normalizeHistoryRow(row, {
            chainId: 'dogecoin-mainnet',
            address: DOGE_ADDRESS,
        });

        expect(classifyEntryDetailAction(entry)).toBe('dogepay');
        expect(applyHistoryFilters([entry], {
            actionTypes: new Set(['dogepay']),
            walletAddresses: new Set([DOGE_ADDRESS]),
        })).toEqual([entry]);
    });
});
