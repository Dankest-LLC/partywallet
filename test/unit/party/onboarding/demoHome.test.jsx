// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';

import { synthesizeDemoBalances, synthesizeDemoHistory } from '../../../../packages/core/src/flows/demoFixtures.js';

describe('PartyWallet demo Home fixtures', () => {
    it('builds Bitcoin and Dogecoin Home rows without Litecoin or a network reader', () => {
        const addresses = {
            'bitcoin-mainnet': [{
                address: 'bc1qpartywalletdemo',
                label: 'Bitcoin demo',
                addressType: 'p2wpkh',
                derivationPath: "m/84'/0'/0'/0/0",
            }],
            'dogecoin-mainnet': [{
                address: 'DPartyWalletDemo',
                label: 'Dogecoin demo',
                addressType: 'p2pkh',
                derivationPath: "m/44'/3'/0'/0/0",
            }],
        };

        const balances = synthesizeDemoBalances(addresses);
        expect(Object.keys(balances)).toEqual(['bitcoin-mainnet', 'dogecoin-mainnet']);
        expect(balances['bitcoin-mainnet'][0].balances.native.tick).toBe('BTC');
        expect(balances['dogecoin-mainnet'][0].balances.native.tick).toBe('DOGE');
        expect(() => synthesizeDemoHistory('bitcoin-mainnet', addresses['bitcoin-mainnet'][0].address))
            .not.toThrow();
        expect(() => synthesizeDemoHistory('dogecoin-mainnet', addresses['dogecoin-mainnet'][0].address))
            .not.toThrow();

        const homeRows = Object.entries(balances).flatMap(([chainId, entries]) => (
            entries.map(({ balances: entry }) => `${chainId}:${entry.native.tick}`)
        ));
        expect(homeRows).toEqual(expect.arrayContaining([
            'bitcoin-mainnet:BTC',
            'dogecoin-mainnet:DOGE',
        ]));
        expect(homeRows.some((key) => key.startsWith('litecoin-'))).toBe(false);
    });
});
