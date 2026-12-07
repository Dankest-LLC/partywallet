// @vitest-environment node

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it, vi } from 'vitest';
import {
    composePartyActionForConfirm,
    mapPartyActionRequest,
} from '../../../../packages/party/src/sdk/partyActions.js';

const SOURCE = 'bcrt1q7gt98vnw24ymat9u06w8dupj6kc80lfcwvcrqr';
const ORACLE = 'bcrt1qyhegr2t8pfgnzpgkqj24wlts4va7zewzkz96cp';
const ACTION_DATA = {
    action: 'DISPENSER',
    params: {
        VERSION: '0',
        GIVE_COIN: 'BTC',
        GIVE_TICK: 'PWPROOFNAMED',
        GIVE_AMOUNT: '1',
        GIVE_ESCROW: '5',
        GET_COIN: 'BTC',
        GET_AMOUNT: '0',
        FIAT_AMOUNT: '12.34',
        ORACLE_ADDRESS: ORACLE,
    },
};

describe('PartyWallet oracle dispenser composition', () => {
    it('maps the F8 oracle dispenser to protocol quantities and fiat cents', async () => {
        const request = await mapPartyActionRequest({
            actionData: ACTION_DATA,
            query: { getAssetInfo: vi.fn(async () => ({ divisible: true })) },
            config: { protocol: 'counterparty', nativeAsset: 'BTC', protocolAsset: 'XCP' },
            source: SOURCE,
        });

        expect(request).toEqual({
            method: 'dispenser',
            params: {
                asset: 'PWPROOFNAMED',
                give_quantity: 100_000_000n,
                escrow_quantity: 500_000_000n,
                mainchainrate: 1234n,
                status: 0,
                oracle_address: ORACLE,
            },
            confirmation: { divisible: true },
        });
    });

    it.each([
        ['Counterparty', 'btc_out', 1028],
        ['Dogeparty', 'doge_out', 308_500_000],
    ])('approves the protocol-composed %s F8 oracle fee for confirm', async (
        _protocol, outputField, fee,
    ) => {
        const composeAction = vi.fn(async () => ({
            actionString: 'DISPENSER|0',
            psbt: '70736274ff',
            encoding: 'OP_RETURN',
            expectedOutputs: [],
            composed: { [outputField]: fee },
        }));
        const sdk = {
            network: outputField === 'doge_out' ? 'dogecoin-regtest' : 'bitcoin-regtest',
            party: { composeAction },
        };

        const composed = await composePartyActionForConfirm({
            sdk,
            actionData: ACTION_DATA,
            encoderOpts: { pubkey: '02'.padEnd(66, '1'), change: SOURCE, feePerKb: 1000 },
            source: SOURCE,
        });

        expect(composeAction).toHaveBeenCalledWith('dispenser', expect.objectContaining({
            actionData: ACTION_DATA,
        }));
        expect(composed.oracleFeeQuote).toEqual({
            valid: true,
            oracleAddress: ORACLE,
            requiredFeeSats: fee,
            belowDust: false,
        });
        expect(composed.expectedOutputs.addressed).toEqual([
            { address: ORACLE, value: fee, isAds: false },
        ]);
    });
});
