// @vitest-environment node

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it, vi } from 'vitest';
import { checkOutputSet } from '../../../../packages/core/src/flows/confirmChecks.js';
import { composeForConfirm } from '../../../../packages/core/src/flows/composeForConfirm.js';
import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';

const COUNTERPARTY_SOURCE = 'mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW';
const COUNTERPARTY_ORACLE = 'neVatF3PnJ55aKqNEaHK64CyE4S2m6hpaZ';
const DOGEPARTY_SOURCE = 'mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW';
const DOGEPARTY_ORACLE = 'nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi';
const DOGECOIN_ORACLE = 'mjhmwsnGRjnu3kyantFW4gzJbRWwYQAug4';

describe('Oracle dispenser refill confirmation', () => {
    it.each([
        {
            protocol: 'Counterparty',
            chainId: 'bitcoin-testnet',
            source: COUNTERPARTY_SOURCE,
            requestOracle: COUNTERPARTY_ORACLE,
            outputOracle: COUNTERPARTY_ORACLE,
            outputField: 'btc_out',
            fee: 1028,
        },
        {
            protocol: 'Dogeparty',
            chainId: 'dogecoin-regtest',
            source: DOGEPARTY_SOURCE,
            requestOracle: DOGEPARTY_ORACLE,
            outputOracle: DOGECOIN_ORACLE,
            outputField: 'doge_out',
            fee: 308_500_000,
        },
    ])('approves the resolved $protocol repeat-open oracle fee through the app compose path', async ({
        chainId, source, requestOracle, outputOracle, outputField, fee,
    }) => {
        const actionData = {
            action: 'DISPENSER',
            params: { VERSION: '2', DISPENSER_ACTION_INDEX: '9', GIVE_ESCROW: '3' },
        };
        const composeAction = vi.fn(async () => ({
            actionString: 'DISPENSER|0',
            psbt: '70736274ff',
            encoding: 'OP_RETURN',
            carrierOutputs: [],
            request: { oracle_address: requestOracle },
            composed: { [outputField]: fee },
        }));
        const sdk = {
            partyWallet: true,
            network: chainId,
            encoder: {},
            party: { composeAction },
        };

        const composed = await composeForConfirm({
            sdkRegistry: { get: () => sdk },
            chainRegistry: defaultRegistry(),
            vault: {},
            chainId,
            actionData,
            encoderOpts: { pubkey: '02'.padEnd(66, '1'), change: source, feePerKb: 1000 },
            source,
        });
        const checked = checkOutputSet({
            psbtHex: composed.psbt,
            expected: composed.expectedOutputs,
            ownAddresses: [source],
            decomposePsbt: vi.fn(() => ({
                outputs: [{
                    address: outputOracle,
                    value: fee,
                    scriptPubKeyHex: '76a914',
                    scriptType: 'p2pkh',
                }],
            })),
        });
        const changedFee = checkOutputSet({
            psbtHex: composed.psbt,
            expected: composed.expectedOutputs,
            ownAddresses: [source],
            decomposePsbt: vi.fn(() => ({
                outputs: [{
                    address: outputOracle,
                    value: fee + 1,
                    scriptPubKeyHex: '76a914',
                    scriptType: 'p2pkh',
                }],
            })),
        });

        expect(composeAction).toHaveBeenCalledWith('dispenser', expect.objectContaining({ actionData }));
        expect(composed.expectedOutputs.addressed).toEqual([
            { address: outputOracle, value: fee, isAds: false },
        ]);
        expect(checked).toMatchObject({ ok: true, unexpected: [], missing: [] });
        expect(changedFee).toMatchObject({ ok: false });
    });
});
