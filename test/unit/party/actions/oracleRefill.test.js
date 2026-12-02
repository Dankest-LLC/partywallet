// @vitest-environment node

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it, vi } from 'vitest';
import { checkOutputSet } from '../../../../packages/core/src/flows/confirmChecks.js';
import { composeForConfirm } from '../../../../packages/core/src/flows/composeForConfirm.js';
import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';

const SOURCE = 'mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW';
const ORACLE = 'neVatF3PnJ55aKqNEaHK64CyE4S2m6hpaZ';
const ORACLE_FEE = 1028;

describe('Counterparty oracle dispenser refill confirmation', () => {
    it('approves the resolved repeat-open oracle fee through the app compose path', async () => {
        const actionData = {
            action: 'DISPENSER',
            params: { VERSION: '2', DISPENSER_ACTION_INDEX: '9', GIVE_ESCROW: '3' },
        };
        const composeAction = vi.fn(async () => ({
            actionString: 'DISPENSER|0',
            psbt: '70736274ff',
            encoding: 'OP_RETURN',
            carrierOutputs: [],
            request: { oracle_address: ORACLE },
            composed: { btc_out: ORACLE_FEE },
        }));
        const sdk = {
            partyWallet: true,
            network: 'bitcoin-testnet',
            encoder: {},
            party: { composeAction },
        };

        const composed = await composeForConfirm({
            sdkRegistry: { get: () => sdk },
            chainRegistry: defaultRegistry(),
            vault: {},
            chainId: 'bitcoin-testnet',
            actionData,
            encoderOpts: { pubkey: '02'.padEnd(66, '1'), change: SOURCE, feePerKb: 1000 },
            source: SOURCE,
        });
        const checked = checkOutputSet({
            psbtHex: composed.psbt,
            expected: composed.expectedOutputs,
            ownAddresses: [SOURCE],
            decomposePsbt: vi.fn(() => ({
                outputs: [{
                    address: ORACLE,
                    value: ORACLE_FEE,
                    scriptPubKeyHex: '76a914',
                    scriptType: 'p2pkh',
                }],
            })),
        });
        const changedFee = checkOutputSet({
            psbtHex: composed.psbt,
            expected: composed.expectedOutputs,
            ownAddresses: [SOURCE],
            decomposePsbt: vi.fn(() => ({
                outputs: [{
                    address: ORACLE,
                    value: ORACLE_FEE + 1,
                    scriptPubKeyHex: '76a914',
                    scriptType: 'p2pkh',
                }],
            })),
        });

        expect(composeAction).toHaveBeenCalledWith('dispenser', expect.objectContaining({ actionData }));
        expect(composed.expectedOutputs.addressed).toEqual([
            { address: ORACLE, value: ORACLE_FEE, isAds: false },
        ]);
        expect(checked).toMatchObject({ ok: true, unexpected: [], missing: [] });
        expect(changedFee).toMatchObject({ ok: false });
    });
});
