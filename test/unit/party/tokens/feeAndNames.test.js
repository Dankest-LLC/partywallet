// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';
import { partyAssetLongname } from '../../../../packages/party/src/subassetNames.js';

class LocalSdk {
    constructor() {
        this.wallet = {};
        this.auth = {};
    }
}

describe('PartyWallet issuance fee quotes', () => {
    it.each([
        ['bitcoin-mainnet', 'PARTYTOKEN', '0.5'],
        ['bitcoin-mainnet', 'PARENT.CHILD', '0'],
        ['bitcoin-mainnet', 'A95428956661682999', '0'],
        ['dogecoin-mainnet', 'PARTYTOKEN', '0.5'],
        ['dogecoin-mainnet', 'PARENT.CHILD', '0.25'],
        ['dogecoin-mainnet', 'A95428956661682999', '0.10'],
    ])('quotes %s issuance of %s as %s protocol tokens', async (network, tick, fee) => {
        const sdk = createPartySdkFactory(LocalSdk)({ network });

        await expect(sdk.quoteNativeFee({
            action: 'ISSUE',
            params: { VERSION: '0', TICK: tick },
        })).resolves.toMatchObject({
            supported: true,
            valid: true,
            xchainFee: fee,
        });
    });

    it.each([
        [{ VERSION: '1', TICK: 'PARTYTOKEN', DESCRIPTION: 'updated' }],
        [{ VERSION: '0', TICK: 'PARTYTOKEN', RESET: '1', MINT_SUPPLY: '10' }],
        [{ VERSION: '0', TICK: 'PARTYTOKEN', TRANSFER: 'DNewOwner' }],
    ])('keeps an existing Dogeparty asset update free', async (params) => {
        const sdk = createPartySdkFactory(LocalSdk)({ network: 'dogecoin-mainnet' });

        await expect(sdk.quoteNativeFee({ action: 'ISSUE', params })).resolves.toMatchObject({
            supported: true,
            valid: true,
            xchainFee: '0',
        });
    });
});

describe('PartyWallet subasset long names', () => {
    it('reads the stored-case long name from Dogeparty balance and asset rows', () => {
        expect(partyAssetLongname({
            asset: 'A7697262022458764950',
            asset_longname: 'PARENT.Child',
        })).toBe('PARENT.Child');
        expect(partyAssetLongname({
            asset: 'A7697262022458764950',
            asset_info: { asset_longname: 'PARENT.Child' },
        })).toBe('PARENT.Child');
    });
});
