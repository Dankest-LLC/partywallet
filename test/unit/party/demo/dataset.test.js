// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it, vi } from 'vitest';
import {
    demoMessaging,
    synthesizeDemoBalances,
    synthesizeDemoHistory,
    synthesizeDemoNativePrices,
} from '../../../../packages/core/src/flows/demoFixtures.js';

const ADDRESSES = {
    'bitcoin-mainnet': [{
        address: 'bc1qpartydemowallet00000000000000000000001',
        label: 'Bitcoin', addressType: 'p2wpkh', derivationPath: "m/84'/0'/0'/0/0",
    }],
    'dogecoin-mainnet': [{
        address: 'DPartyDemoWallet111111111111111111111',
        label: 'Dogecoin', addressType: 'p2pkh', derivationPath: "m/44'/3'/0'/0/0",
    }],
    'litecoin-mainnet': [{
        address: 'ltc1qpartydemowallet000000000000000000001',
        label: 'Litecoin', addressType: 'p2wpkh', derivationPath: "m/84'/2'/0'/0/0",
    }],
};

const FORBIDDEN_ACTIONS = new Set(['CONTRACT', 'EXECUTE', 'STAKE', 'BRIDGE', 'GOVERNANCE']);

function allAssetRows(balances) {
    return Object.values(balances).flatMap((entries) => entries.flatMap((entry) => (
        entry.balances
            ? [entry.balances.native, ...entry.balances.tokens].filter(Boolean)
            : []
    )));
}

describe('PartyWallet demo dataset', () => {
    it('contains only Bitcoin and Dogecoin protocol holdings', () => {
        const balances = synthesizeDemoBalances(ADDRESSES);
        const rows = allAssetRows(balances);
        const ticks = rows.map((row) => row.tick);

        expect(ticks).toEqual(expect.arrayContaining(['BTC', 'XCP', 'DOGE', 'XDP']));
        expect(ticks).not.toContain('XCHAIN');
        expect(balances['litecoin-mainnet'][0].balances).toEqual({ native: null, tokens: [] });
        expect(rows.find((row) => row.longname === 'PEPECASH.KEK')).toMatchObject({
            tick: 'A95428956661682177', divisibility: 8,
        });
        expect(rows.some((row) => row.divisibility === 8 && !['BTC', 'DOGE'].includes(row.tick))).toBe(true);
        expect(rows.some((row) => row.divisibility === 0)).toBe(true);
    });

    it('prices only BTC, DOGE, and XCP', () => {
        const rows = allAssetRows(synthesizeDemoBalances(ADDRESSES));
        const priced = rows.filter((row) => typeof row.fiatRate === 'number').map((row) => row.tick).sort();
        expect(priced).toEqual(['BTC', 'DOGE', 'XCP']);

        const prices = synthesizeDemoNativePrices(['bitcoin-mainnet', 'dogecoin-mainnet']);
        expect(prices['bitcoin-mainnet']?.priceFiat).toBe(95_000);
        expect(prices['dogecoin-mainnet']?.priceFiat).toBe(0.18);
    });

    it('marks every indivisible holding as permanently supply locked', () => {
        const collectibles = allAssetRows(synthesizeDemoBalances(ADDRESSES))
            .filter((row) => row.divisibility === 0);

        expect(collectibles.length).toBeGreaterThan(0);
        expect(collectibles.every((row) => (
            row.locked === true
            && row.locks?.max_supply === true
            && row.totalSupply === row.maxSupply
        ))).toBe(true);
    });

    it('returns fresh nested collectible metadata for every wallet read', () => {
        const first = synthesizeDemoBalances(ADDRESSES)['bitcoin-mainnet'][0].balances;
        first.tokens.find((row) => row.divisibility === 0).locks.max_supply = false;

        const second = synthesizeDemoBalances(ADDRESSES)['bitcoin-mainnet'][0].balances;
        expect(second.tokens.find((row) => row.divisibility === 0).locks.max_supply).toBe(true);
    });

    it('uses only protocol actions in deterministic history rows', () => {
        const now = 1_800_000_000_000;
        const rows = Object.entries(ADDRESSES).flatMap(([chainId, addresses]) => (
            synthesizeDemoHistory(chainId, addresses[0].address, { now })
        ));
        const actions = rows.map((row) => row.action);

        expect(actions).toEqual(expect.arrayContaining(['SEND', 'ISSUE', 'ORDER', 'DISPENSER']));
        expect(rows.some((row) => row.action === 'SEND' && row.destination === ADDRESSES['bitcoin-mainnet'][0].address)).toBe(true);
        expect(actions.some((action) => FORBIDDEN_ACTIONS.has(action))).toBe(false);
    });

    it('supplies token-detail props without XChain assets or icons', () => {
        const rows = allAssetRows(synthesizeDemoBalances(ADDRESSES));
        for (const row of rows) {
            expect(row.tick.toUpperCase()).not.toBe('XCHAIN');
            expect(String(row.imageUrl || '').toLowerCase()).not.toContain('xchain');
            expect(String(row.imageUrl || '').toLowerCase()).not.toContain('xchain-token-500.png');
        }
    });

    it('keeps Home DeFi reads on orders and dispensers without live calls', async () => {
        const live = {
            getStakesForAddress: vi.fn(() => Promise.reject(new Error('live stake read'))),
            getContractStakesForAddress: vi.fn(() => Promise.reject(new Error('live contract read'))),
            getSwapsForAddress: vi.fn(() => Promise.reject(new Error('live swap read'))),
        };
        const messaging = demoMessaging(live);
        const [btcDispensers, dogeOrders, stakes, contracts, swaps] = await Promise.all([
            messaging.getDispensersForSource({ chainId: 'bitcoin-mainnet', address: 'btc-owner' }),
            messaging.getOrdersForAddress({ chainId: 'dogecoin-mainnet', address: 'doge-owner' }),
            messaging.getStakesForAddress({ chainId: 'bitcoin-mainnet', address: 'btc-owner' }),
            messaging.getContractStakesForAddress({ chainId: 'bitcoin-mainnet', address: 'btc-owner' }),
            messaging.getSwapsForAddress({ chainId: 'dogecoin-mainnet', address: 'doge-owner' }),
        ]);

        expect(btcDispensers.data.map((row) => row.give_tick)).toEqual(['RAREPEPE']);
        expect(dogeOrders.data.map((row) => row.give_tick)).toEqual(['DOGEPEPE']);
        expect(stakes.data).toEqual([]);
        expect(contracts.data).toEqual([]);
        expect(swaps.data).toEqual([]);
        expect(Object.values(live).every((spy) => spy.mock.calls.length === 0)).toBe(true);
    });
});
