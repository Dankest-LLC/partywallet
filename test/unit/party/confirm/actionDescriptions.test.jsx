// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ConfirmStandard } from '../../../../packages/core/src/shared/components/ConfirmStandard.jsx';
import {
    confirmHeadline,
    confirmStatus,
    decodedFacts,
} from '../../../../packages/core/src/shared/utils/confirmStandardModel.js';
import {
    inspectPartyConfirmAction,
    partyConfirmMismatchError,
    withPartyComposeValidationReport,
} from '../../../../packages/party/src/confirm/actionDescriptions.js';
import { createPartySendService } from '../../../../packages/party/src/sdk/partySend.js';
import { counterpartyDescriptor } from '../../../../packages/protocol-counterparty/src/descriptor.ts';

const TXID = '11'.repeat(32);
const OUTPOINT = `${TXID}:2`;
const DESTINATION = 'bcrt1qexampledestination000000000000000000000';

const CASES = [
    {
        actionData: {
            action: 'FAIRMINTER',
            params: {
                TICK: 'PWFAIR', LOT_PRICE: '2', LOT_SIZE: '5', HARD_CAP: '100',
                START_BLOCK: '250', END_BLOCK: '500', LOCK_DESCRIPTION: '1',
                LOCK_QUANTITY: '0',
            },
        },
        request: {
            asset: 'PWFAIR', lot_price: 2n, lot_size: 5n, hard_cap: 100n,
            start_block: 250n, end_block: 500n, lock_description: true,
            lock_quantity: false,
        },
        decodedAction: {
            type: 'fairminter', asset: 'PWFAIR', price: 2n, quantityByPrice: 5n,
            maxMintPerTx: 0n, maxMintPerAddress: 0n, hardCap: 100n,
            premintQuantity: 0n, startBlock: 250, endBlock: 500, softCap: 0n,
            softCapDeadlineBlock: 0, poolQuantity: 0n, burnPayment: false,
            lockDescription: true, lockQuantity: false, divisible: true,
        },
        transaction: { inputs: [], outputs: [] },
        expected: ['Create fair minter for PWFAIR', 'Price2', 'Quantity per mint5', 'Hard cap100', 'Start block250', 'End block500', 'Lock optionsDescription'],
    },
    {
        actionData: { action: 'FAIRMINT', params: { TICK: 'PWFAIR', AMOUNT: '10' } },
        request: { asset: 'PWFAIR', quantity: 1_000_000_000n },
        decodedAction: { type: 'fairmint', asset: 'PWFAIR', quantity: 1_000_000_000n },
        transaction: { inputs: [], outputs: [] },
        expected: ['Fair mint PWFAIR', 'Quantity10'],
    },
    {
        actionData: {
            action: 'ATTACH',
            params: { TICK: 'PWTOKEN', AMOUNT: '5', UTXO_VALUE: '1000', DESTINATION_VOUT: '1' },
        },
        request: { asset: 'PWTOKEN', quantity: 500_000_000n, utxo_value: 1000n, destination_vout: 1 },
        decodedAction: { type: 'attach', asset: 'PWTOKEN', quantity: 500_000_000n, destinationVout: 1 },
        transaction: { inputs: [], outputs: [{ value: 0n }, { value: 1000n }] },
        expected: ['Attach 5 PWTOKEN to a UTXO', 'Destination output1'],
    },
    {
        actionData: { action: 'DETACH', params: { UTXO: OUTPOINT, DESTINATION } },
        request: { utxo: OUTPOINT, destination: DESTINATION },
        decodedAction: { type: 'detach', destination: DESTINATION },
        transaction: { inputs: [{ txid: TXID, vout: 2 }], outputs: [] },
        expected: ['Detach assets from a UTXO', `Outpoint${OUTPOINT}`, `Destination address${DESTINATION}`],
    },
    {
        actionData: {
            action: 'MOVETOUTXO',
            params: { UTXO: OUTPOINT, DESTINATION, UTXO_VALUE: '1200' },
        },
        request: { utxo: OUTPOINT, destination: DESTINATION, utxo_value: 1200n },
        decodedAction: { type: 'movetoutxo', source: OUTPOINT, destination: DESTINATION },
        transaction: {
            inputs: [{ txid: TXID, vout: 2 }],
            outputs: [{ address: DESTINATION, value: 1200n }],
        },
        expected: ['Move attached assets to a UTXO', 'To', `Outpoint${OUTPOINT}`],
    },
];

afterEach(cleanup);

describe('PartyWallet confirmation descriptions', () => {
    it.each(CASES)('renders $actionData.action details without an unknown-action status', (entry) => {
        const inspected = inspectPartyConfirmAction(entry);
        expect(inspected).toMatchObject({ ok: true });

        const decoded = inspected.decoded;
        const head = confirmHeadline({
            actionName: entry.actionData.action,
            decoded,
            sourceAddress: 'bcrt1qsigningaddress00000000000000000000000',
            chainName: 'Bitcoin Regtest',
        });
        const facts = decodedFacts({
            decoded,
            sentence: head.sentence,
            name: head.name,
            address: head.address,
            kind: head.kind,
        });
        const report = withPartyComposeValidationReport(null, { decoded });

        render(
            <ConfirmStandard
                status={confirmStatus({ report })}
                icon={head.icon}
                actionCode={head.actionCode}
                sentence={head.sentence}
                address={head.address}
                addressIsSource={head.address === 'bcrt1qsigningaddress00000000000000000000000'}
                facts={facts}
                chainName="Bitcoin Regtest"
            />,
        );

        expect(screen.getByTestId('confirm-status')).toHaveTextContent('Checked');
        expect(screen.queryByText('Unknown action')).toBeNull();
        expect(screen.queryByTestId('confirm-action-code')).toBeNull();
        const rendered = screen.getByTestId('confirm-modal').textContent;
        for (const value of entry.expected) expect(rendered).toContain(value);
        if (entry.actionData.action === 'MOVETOUTXO') {
            expect(screen.getByTestId('confirm-address')).toHaveAttribute('title', DESTINATION);
        }
    });

    it('flags protocol data that does not match the entered action', () => {
        const inspected = inspectPartyConfirmAction({
            actionData: { action: 'FAIRMINT', params: { TICK: 'PWFAIR', AMOUNT: '10' } },
            request: { asset: 'PWFAIR', quantity: 1_000_000_000n },
            decodedAction: { type: 'fairmint', asset: 'PWFAIR', quantity: 999_999_999n },
            transaction: { inputs: [], outputs: [] },
        });

        expect(inspected).toMatchObject({ ok: false });
        expect(inspected.reason).toContain('Quantity differs');
        expect(partyConfirmMismatchError(inspected.reason)).toMatchObject({
            code: 'PARTY_CONFIRM_MISMATCH',
            detail: inspected.reason,
        });
    });

    it('binds a composed protocol mismatch into the existing PSBT tamper check', async () => {
        const fixture = JSON.parse(readFileSync(
            '/Users/jdog/Sites/partywallet/test/fixtures/counterparty/compose/fairmint.json',
            'utf8',
        )).response;
        const previous = JSON.parse(readFileSync(
            '/Users/jdog/Sites/partywallet/test/fixtures/dogeparty/getrawtransaction-order.json',
            'utf8',
        )).response;
        const fetch = async (input) => {
            const url = new URL(String(input));
            return new Response(JSON.stringify(url.pathname.includes('/v2/bitcoin/transactions/')
                ? previous
                : fixture), { status: 200, headers: { 'content-type': 'application/json' } });
        };
        const service = createPartySendService({
            config: {
                protocol: 'counterparty',
                network: 'testnet4',
                networkKind: 'testnet',
                nativeAsset: 'BTC',
                protocolAsset: 'XCP',
                descriptor: counterpartyDescriptor,
                defaultServers: ['http://127.0.0.1:1'],
            },
            query: { getAssetInfo: async () => ({ divisible: true }) },
            fetch,
        });
        const composed = await service.composeAction('fairmint', {
            actionData: {
                action: 'FAIRMINT',
                params: { TICK: 'A3793747008166936717', AMOUNT: '1' },
            },
            sourceAddress: 'mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW',
            publicKey: '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
        });

        expect(() => service.decoder.decodeActionStringFromPsbt(composed.psbt)).toThrowError(
            expect.objectContaining({ code: 'PARTY_CONFIRM_MISMATCH' }),
        );
    });
});
