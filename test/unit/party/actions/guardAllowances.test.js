// @vitest-environment node

// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it, vi } from 'vitest';
import { checkOutputSet } from '../../../../packages/core/src/flows/confirmChecks.js';
import { composePartyActionForConfirm } from '../../../../packages/party/src/sdk/partyActions.js';

const SOURCE = 'mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW';
const NEW_OWNER = 'neVatF3PnJ55aKqNEaHK64CyE4S2m6hpaZ';
const ORACLE = 'nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi';

function outputSet(expected, outputs) {
    return checkOutputSet({
        psbtHex: '70736274ff',
        expected,
        ownAddresses: [SOURCE],
        decomposePsbt: vi.fn(() => ({ outputs })),
    });
}

async function allowances({ network, actionData, composed }) {
    const sdk = {
        network,
        party: { composeAction: vi.fn(async () => ({
            actionString: 'approved-action',
            psbt: '70736274ff',
            encoding: 'OP_RETURN',
            expectedOutputs: [],
            ...composed,
        })) },
    };
    const result = await composePartyActionForConfirm({
        sdk,
        actionData,
        encoderOpts: { pubkey: '02'.padEnd(66, '1'), change: SOURCE, customOutputs: [] },
        source: SOURCE,
    });
    return result.expectedOutputs;
}

function addressedOutput(address, value) {
    return { address, value, scriptPubKeyHex: '76a914', scriptType: 'p2pkh' };
}

describe('PartyWallet confirmation guard allowances', () => {
    it.each([
        ['bitcoin-testnet', 330],
        ['dogecoin-testnet', 1_000_000],
    ])('binds an ownership transfer on %s to one protocol-dust output', async (network, dust) => {
        const expected = await allowances({
            network,
            actionData: {
                action: 'ISSUE',
                params: { VERSION: '0', TICK: 'PWFIXTURE', TRANSFER: NEW_OWNER },
            },
            composed: {
                expectedOutputs: [{ address: ORACLE, value: 99_000_000 }],
                composed: { btc_out: dust, doge_out: dust },
            },
        });
        const exact = addressedOutput(NEW_OWNER, dust);

        expect(expected.addressed).toEqual([{ address: NEW_OWNER, value: dust, isAds: false }]);
        expect(outputSet(expected, [exact])).toMatchObject({ ok: true, unexpected: [], missing: [] });
        expect(outputSet(expected, [exact, addressedOutput(ORACLE, 1)])).toMatchObject({ ok: false });
        expect(outputSet(expected, [addressedOutput(NEW_OWNER, dust + 1)])).toMatchObject({ ok: false });
    });

    it('binds every multisig broadcast carrier by script and protocol value', async () => {
        const carriers = [
            { scriptPubKeyHex: `51${'21'.repeat(35)}52ae`, maxValue: 1_000_000n },
            { scriptPubKeyHex: `51${'22'.repeat(35)}52ae`, maxValue: 1_000_000n },
        ];
        const expected = await allowances({
            network: 'dogecoin-testnet',
            actionData: { action: 'BROADCAST', params: { VERSION: '0', TEXT: 'long payload' } },
            composed: { encoding: 'MULTISIGN', carrierOutputs: carriers },
        });
        const exact = carriers.map((carrier) => ({
            address: null,
            value: carrier.maxValue,
            scriptPubKeyHex: carrier.scriptPubKeyHex,
            scriptType: 'unknown',
        }));

        expect(expected.carriers).toEqual(carriers);
        expect(expected.carrierExactCount).toBe(2);
        expect(outputSet(expected, exact)).toMatchObject({ ok: true, carrierCount: 2 });
        expect(outputSet(expected, [...exact, addressedOutput(ORACLE, 1)])).toMatchObject({ ok: false });
        expect(outputSet(expected, [exact[0], { ...exact[1], value: 1_000_001n }]))
            .toMatchObject({ ok: false, carrierCount: 1 });
    });

    it('binds an oracle dispenser to the selected oracle and accounted usage fee', async () => {
        const fee = 308_500_000;
        const expected = await allowances({
            network: 'dogecoin-testnet',
            actionData: {
                action: 'DISPENSER',
                params: {
                    VERSION: '0', GIVE_TICK: 'PWFIXTURE', GIVE_ESCROW: '2',
                    FIAT_AMOUNT: '12.34', ORACLE_ADDRESS: ORACLE,
                },
            },
            composed: {
                expectedOutputs: [{ address: NEW_OWNER, value: fee }],
                composed: { doge_out: fee },
            },
        });
        const exact = addressedOutput(ORACLE, fee);

        expect(expected.addressed).toEqual([{ address: ORACLE, value: fee, isAds: false }]);
        expect(outputSet(expected, [exact])).toMatchObject({ ok: true, unexpected: [], missing: [] });
        expect(outputSet(expected, [exact, addressedOutput(NEW_OWNER, 1)])).toMatchObject({ ok: false });
        expect(outputSet(expected, [addressedOutput(ORACLE, fee + 1)])).toMatchObject({ ok: false });
    });
});
