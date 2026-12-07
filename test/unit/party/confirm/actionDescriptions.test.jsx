// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ConfirmStandard } from '../../../../packages/core/src/shared/components/ConfirmStandard.jsx';
import { registerLocale, setLocale } from '../../../../packages/core/src/i18n/index.js';
import es from '../../../../packages/core/src/i18n/locales/es/index.js';
import {
    confirmHeadline,
    confirmStatus,
    decodedFacts,
} from '../../../../packages/core/src/shared/utils/confirmStandardModel.js';
import { submitFailureMessage } from '../../../../packages/core/src/shared/utils/submitFailureMessage.js';
import {
    inspectPartyConfirmAction,
    partyConfirmMismatchError,
    withPartyComposeValidationReport,
} from '../../../../packages/party/src/confirm/actionDescriptions.js';
import { createPartySendService } from '../../../../packages/party/src/sdk/partySend.js';
import { counterpartyDescriptor } from '../../../../packages/protocol-counterparty/src/descriptor.ts';
import { scriptAddress as counterpartyScriptAddress } from '../../../../packages/protocol-counterparty/src/decoder/address.ts';
import { decodeCounterpartyData } from '../../../../packages/protocol-counterparty/src/decoder/index.ts';
import { scriptAddress as dogepartyScriptAddress } from '../../../../packages/protocol-dogeparty/src/decoder/address.ts';
import { decodeDogepartyData } from '../../../../packages/protocol-dogeparty/src/decoder/index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, '..', '..', '..', 'fixtures');
const TXID = '11'.repeat(32);
const OUTPOINT = `${TXID}:2`;
const DESTINATION = 'bcrt1qexampledestination000000000000000000000';
const P2WPKH = Uint8Array.from([0, 20, ...new Uint8Array(20).fill(1)]);
const OP_RETURN = Uint8Array.from([0x6a, 1, 1]);
const SUBASSET_DIGITS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-_@!';
const SUBASSET_ID = 26n ** 12n + 123n;
const p2pkh = (hash) => Uint8Array.from(
    `76a914${hash}88ac`.match(/../g),
    (pair) => Number.parseInt(pair, 16),
);
const p2sh = (hash) => Uint8Array.from(
    `a914${hash}87`.match(/../g),
    (pair) => Number.parseInt(pair, 16),
);

function joinBytes(...parts) {
    const result = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
    let offset = 0;
    for (const part of parts) {
        result.set(part, offset);
        offset += part.length;
    }
    return result;
}

function uint64(value) {
    const bytes = new Uint8Array(8);
    new DataView(bytes.buffer).setBigUint64(0, value, false);
    return bytes;
}

function compactSubasset(longname) {
    let value = 0n;
    for (const character of longname) {
        const digit = SUBASSET_DIGITS.indexOf(character) + 1;
        if (digit === 0) throw new Error(`Unsupported subasset character: ${character}`);
        value = value * 68n + BigInt(digit);
    }
    const bytes = [];
    while (value > 0n) {
        bytes.unshift(Number(value % 256n));
        value /= 256n;
    }
    return Uint8Array.from(bytes);
}

function decodedSubassetIssuance(protocol, longname) {
    const compact = compactSubasset(longname);
    const common = [
        uint64(SUBASSET_ID),
        uint64(100n),
        Uint8Array.of(0, 0, 0, compact.length),
        compact,
        new TextEncoder().encode('child'),
    ];
    return protocol === 'counterparty'
        ? decodeCounterpartyData(joinBytes(Uint8Array.of(23), ...common))
        : decodeDogepartyData(joinBytes(Uint8Array.of(21), ...common));
}

const CASES = [
    {
        actionData: {
            action: 'FAIRMINTER',
            params: {
                TICK: 'PWFAIR', LOT_PRICE: '0', LOT_SIZE: '1',
                MAX_MINT_PER_TX: '20', HARD_CAP: '1000',
                SOFT_CAP: '500', START_BLOCK: '250', END_BLOCK: '500', LOCK_DESCRIPTION: '1',
                LOCK_QUANTITY: '0',
            },
        },
        request: {
            asset: 'PWFAIR', lot_price: 0n, lot_size: 100_000_000n,
            max_mint_per_tx: 2_000_000_000n, hard_cap: 100_000_000_000n,
            soft_cap: 50_000_000_000n,
            start_block: 250n, end_block: 500n, lock_description: true,
            lock_quantity: false,
        },
        decodedAction: {
            type: 'fairminter', asset: 'PWFAIR', price: 0n, quantityByPrice: 100_000_000n,
            maxMintPerTx: 2_000_000_000n, maxMintPerAddress: 0n, hardCap: 100_000_000_000n,
            premintQuantity: 0n, startBlock: 250, endBlock: 500, softCap: 50_000_000_000n,
            softCapDeadlineBlock: 0, poolQuantity: 0n, burnPayment: false,
            lockDescription: true, lockQuantity: false, divisible: true,
        },
        transaction: { inputs: [], outputs: [] },
        expected: [
            'Create fair minter for PWFAIR', 'Price0 XCP', 'Price unit1 PWFAIR',
            'Maximum per transaction20 PWFAIR',
            'Hard cap1000 PWFAIR', 'Soft cap500 PWFAIR', 'Start block250', 'End block500',
            'Lock optionsDescription',
        ],
    },
    {
        actionData: { action: 'FAIRMINT', params: { TICK: 'PWFREE', AMOUNT: '' } },
        request: { asset: 'PWFREE' },
        decodedAction: { type: 'fairmint', asset: 'PWFREE', quantity: 0n },
        confirmationData: { fairminter: {
            asset: 'PWFREE', price: 0, quantity_by_price: 100_000_000,
            quantity_by_price_normalized: '1', max_mint_per_tx: 2_000_000_000,
            max_mint_per_tx_normalized: '20', asset_info: { divisible: true },
        } },
        transaction: { inputs: [], outputs: [] },
        expected: [
            'Fair mint PWFREE', 'Quantity20', 'Price unit1 PWFREE',
            'Maximum per transaction20 PWFREE',
        ],
    },
    {
        actionData: { action: 'FAIRMINT', params: { TICK: 'PWFAIR', AMOUNT: '2' } },
        request: { asset: 'PWFAIR', quantity: 200_000_000n },
        decodedAction: { type: 'fairmint', asset: 'PWFAIR', quantity: 200_000_000n },
        confirmationData: { fairminter: {
            asset: 'PWFAIR', price: 50_000_000, price_normalized: '0.5',
            quantity_by_price: 100_000_000, quantity_by_price_normalized: '1',
            max_mint_per_tx: 500_000_000, max_mint_per_tx_normalized: '5',
            asset_info: { divisible: true },
        } },
        transaction: { inputs: [], outputs: [] },
        expected: [
            'Fair mint PWFAIR', 'Quantity2', 'Price unit1 PWFAIR',
            'Maximum per transaction5 PWFAIR', 'Cost1 XCP',
        ],
    },
    {
        actionData: { action: 'BROADCAST', params: { MESSAGE: 'Proof message' } },
        request: { timestamp: 1_700_000_000, value: -1, fee_fraction: 0, text: 'Proof message' },
        decodedAction: {
            type: 'broadcast', timestamp: 1_700_000_000, value: -1,
            feeFraction: 0, text: 'Proof message',
        },
        transaction: { inputs: [], outputs: [] },
        expected: ['Broadcast a message', 'MessageProof message', 'Value-1', 'Fee fraction0'],
    },
    {
        actionData: {
            action: 'ATTACH',
            params: { TICK: 'PWTOKEN', AMOUNT: '5', UTXO_VALUE: '1000' },
        },
        request: { asset: 'PWTOKEN', quantity: 500_000_000n, utxo_value: 1000n },
        decodedAction: { type: 'attach', asset: 'PWTOKEN', quantity: 500_000_000n, destinationVout: null },
        transaction: { inputs: [], outputs: [
            { value: 0n, scriptPubKey: OP_RETURN },
            { value: 1000n, scriptPubKey: P2WPKH },
        ] },
        expected: ['Attach 5 PWTOKEN to a UTXO', 'Destination output1'],
    },
    {
        actionData: { action: 'DETACH', params: { UTXO: OUTPOINT, DESTINATION } },
        request: { utxo: OUTPOINT, destination: DESTINATION },
        decodedAction: { type: 'detach', destination: DESTINATION },
        confirmationData: { balances: [{
            asset: 'PWTOKEN', quantity: 500_000_000,
            quantity_normalized: '5', asset_info: { divisible: true },
        }] },
        transaction: { inputs: [{ txid: TXID, vout: 2 }], outputs: [] },
        expected: ['Detach 5 PWTOKEN from a UTXO', 'Assets5 PWTOKEN', `Outpoint${OUTPOINT}`, `Destination address${DESTINATION}`],
    },
    {
        actionData: { action: 'COINPAY', params: { ORDER_MATCH_ID: `${'22'.repeat(32)}_${'33'.repeat(32)}` } },
        request: { order_match_id: `${'22'.repeat(32)}_${'33'.repeat(32)}` },
        decodedAction: { type: 'btcpay', orderMatchId: `${'22'.repeat(32)}${'33'.repeat(32)}` },
        expectedOutputs: [{ address: DESTINATION, value: 50_000_000 }],
        nativeAsset: 'BTC',
        transaction: { inputs: [], outputs: [] },
        expected: [`Pay 0.5 BTC to ${DESTINATION}`, `Payee${DESTINATION}`],
    },
    {
        actionData: {
            action: 'MOVETOUTXO',
            params: { UTXO: OUTPOINT, DESTINATION, UTXO_VALUE: '1200' },
        },
        request: { utxo: OUTPOINT, destination: DESTINATION, utxo_value: 1200n },
        decodedAction: { type: 'movetoutxo', source: OUTPOINT, destinationVout: 0 },
        transaction: {
            inputs: [{ txid: TXID, vout: 2 }],
            outputs: [{ address: DESTINATION, value: 1200n }],
        },
        expected: [
            'Move attached assets to a UTXO', `Outpoint${OUTPOINT}`,
            `Destination address${DESTINATION}`,
        ],
    },
];

afterEach(async () => {
    cleanup();
    await setLocale('en');
});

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
    });

    it.each([
        {
            protocol: 'counterparty',
            network: 'testnet4',
            fixture: 'counterparty/compose/broadcast.json',
            transaction: (response) => response.result.rawtransaction,
            request: {
                timestamp: 0, value: 0, fee_fraction: 0,
                text: 'PartyWallet fixture capture',
            },
        },
        {
            protocol: 'dogeparty',
            network: 'testnet',
            fixture: 'dogeparty/create-broadcast.json',
            transaction: (response) => response.result.tx_hex,
            request: {
                timestamp: 1_700_000_000, value: 1.25, fee_fraction: 0,
                text: 'PartyWallet fixture',
            },
        },
    ])('decodes and displays the $protocol broadcast bytes', ({
        protocol, network, fixture, transaction, request,
    }) => {
        const response = JSON.parse(readFileSync(
            join(fixtures, fixture),
            'utf8',
        )).response;
        const inspected = inspectPartyConfirmAction({
            actionData: { action: 'BROADCAST', params: { MESSAGE: request.text } },
            request,
            rawtransaction: transaction(response),
            protocol,
            network,
        });

        expect(inspected).toMatchObject({
            ok: true,
            decoded: {
                summary: 'Broadcast a message',
                details: expect.arrayContaining([
                    { label: 'Message', value: request.text },
                    { label: 'Value', value: String(request.value) },
                    { label: 'Fee fraction', value: '0' },
                ]),
            },
        });
    });

    describe.each([
        ['counterparty', 'BTC', '0.00025', 25_000n],
        ['dogeparty', 'DOGE', '1.25', 125_000_000n],
    ])('%s dispenser confirmation', (protocol, nativeAsset, price, mainchainRate) => {
        const request = {
            asset: 'PWFIXTURE', give_quantity: 50_000_000n,
            escrow_quantity: 100_000_000n, mainchainrate: mainchainRate, status: 0,
        };

        it('shows the decoded terms in the units entered by the user', () => {
            const inspected = inspectPartyConfirmAction({
                actionData: {
                    action: 'DISPENSER',
                    params: {
                        GIVE_TICK: request.asset,
                        GIVE_AMOUNT: '0.5',
                        GIVE_ESCROW: '1',
                        GET_AMOUNT: price,
                    },
                },
                confirmationData: { divisible: true },
                request,
                decodedAction: {
                    type: 'dispenser', asset: request.asset,
                    giveQuantity: request.give_quantity,
                    escrowQuantity: request.escrow_quantity,
                    mainchainRate, status: 0,
                    actionAddress: null, oracleAddress: null,
                },
                transaction: { inputs: [], outputs: [] },
                protocol,
                nativeAsset,
            });

            expect(inspected).toMatchObject({
                ok: true,
                decoded: {
                    details: expect.arrayContaining([
                        { label: 'Give per fill', labelKey: 'party.confirm.givePerFill', value: '0.5' },
                        { label: 'Escrow quantity', labelKey: 'party.confirm.escrowQuantity', value: '1' },
                        { label: 'Price', labelKey: 'party.confirm.price', value: `${price} ${nativeAsset}` },
                    ]),
                },
            });
            const head = confirmHeadline({
                actionName: 'DISPENSER',
                decoded: inspected.decoded,
                sourceAddress: 'bcrt1qsigningaddress00000000000000000000000',
                chainName: `${nativeAsset} Regtest`,
            });
            render(
                <ConfirmStandard
                    status={confirmStatus({
                        report: withPartyComposeValidationReport(null, { decoded: inspected.decoded }),
                    })}
                    icon={head.icon}
                    sentence={head.sentence}
                    facts={decodedFacts({
                        decoded: inspected.decoded,
                        sentence: head.sentence,
                        name: head.name,
                        address: head.address,
                        kind: head.kind,
                    })}
                    chainName={`${nativeAsset} Regtest`}
                />,
            );
            expect(screen.getByTestId('confirm-modal')).toHaveTextContent('Give per fill0.5');
            expect(screen.getByTestId('confirm-modal')).toHaveTextContent('Escrow quantity1');
            expect(screen.getByTestId('confirm-modal')).toHaveTextContent(`Price${price} ${nativeAsset}`);
        });

        it('refuses a forged decoded price', () => {
            const inspected = inspectPartyConfirmAction({
                actionData: { action: 'DISPENSER', params: { GET_AMOUNT: price } },
                request,
                decodedAction: {
                    type: 'dispenser', asset: request.asset,
                    giveQuantity: request.give_quantity,
                    escrowQuantity: request.escrow_quantity,
                    mainchainRate: mainchainRate + 1n, status: 0,
                    actionAddress: null, oracleAddress: null,
                },
                transaction: { inputs: [], outputs: [] },
                protocol,
                nativeAsset,
            });

            expect(inspected).toMatchObject({
                ok: false,
                reason: expect.stringContaining('Price differs'),
            });
        });

        it('does not display entered amounts that differ from decoded values', () => {
            const inspected = inspectPartyConfirmAction({
                actionData: {
                    action: 'DISPENSER',
                    params: { GIVE_AMOUNT: '7', GIVE_ESCROW: '8', GET_AMOUNT: '9' },
                },
                confirmationData: { divisible: true },
                request,
                decodedAction: {
                    type: 'dispenser', asset: request.asset,
                    giveQuantity: request.give_quantity,
                    escrowQuantity: request.escrow_quantity,
                    mainchainRate, status: 0,
                    actionAddress: null, oracleAddress: null,
                },
                transaction: { inputs: [], outputs: [] },
                protocol,
                nativeAsset,
            });

            expect(inspected).toMatchObject({
                ok: true,
                decoded: { details: expect.arrayContaining([
                    expect.objectContaining({ label: 'Give per fill', value: '0.5' }),
                    expect.objectContaining({ label: 'Escrow quantity', value: '1' }),
                    expect.objectContaining({ label: 'Price', value: `${price} ${nativeAsset}` }),
                ]) },
            });
        });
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

    it('refuses a move-to-UTXO compose response with a different destination', () => {
        const inspected = inspectPartyConfirmAction({
            actionData: {
                action: 'MOVETOUTXO',
                params: { UTXO: OUTPOINT, DESTINATION },
            },
            request: { utxo: OUTPOINT, destination: DESTINATION },
            decodedAction: {
                type: 'movetoutxo',
                source: OUTPOINT,
                destination: 'bcrt1qforgeddestination00000000000000000000000',
            },
            transaction: {
                inputs: [{ txid: TXID, vout: 2 }],
                outputs: [{ address: DESTINATION, value: 1200n }],
            },
        });

        expect(inspected).toMatchObject({
            ok: false,
            reason: expect.stringContaining('Destination address differs'),
        });
    });

    it('describes an implicit detach destination as returning to the owning address', () => {
        const inspected = inspectPartyConfirmAction({
            actionData: { action: 'DETACH', params: { UTXO: OUTPOINT } },
            request: { utxo: OUTPOINT },
            decodedAction: { type: 'detach', destination: null },
            transaction: { inputs: [{ txid: TXID, vout: 2 }], outputs: [] },
        });

        expect(inspected).toMatchObject({
            ok: true,
            decoded: {
                details: expect.arrayContaining([
                    expect.objectContaining({
                        label: 'Destination address',
                        value: 'Returns to owning address',
                    }),
                ]),
            },
        });
    });

    it('localizes the UTXO confirmation labels at the rendered-facts boundary', async () => {
        registerLocale('es', es);
        await setLocale('es');
        const inspected = inspectPartyConfirmAction({
            actionData: { action: 'DETACH', params: { UTXO: OUTPOINT } },
            request: { utxo: OUTPOINT },
            decodedAction: { type: 'detach', destination: null },
            transaction: { inputs: [{ txid: TXID, vout: 2 }], outputs: [] },
        });
        const facts = decodedFacts({
            decoded: inspected.decoded,
            sentence: inspected.decoded.summary,
            kind: 'review',
        });

        expect(facts).toEqual(expect.arrayContaining([
            expect.objectContaining({ label: 'Punto de salida', value: OUTPOINT }),
            expect.objectContaining({
                label: 'Dirección de destino',
                value: 'Vuelve a la dirección del propietario',
            }),
        ]));
    });

    describe.each([
        ['counterparty', 'XCP'],
        ['dogeparty', 'XDP'],
    ])('%s dividend confirmation', (protocol, dividendAsset) => {
        const request = {
            asset: 'PWFIXTURE',
            dividend_asset: dividendAsset,
            quantity_per_unit: 10_000_000n,
        };

        it('shows which token holders receive the dividend', () => {
            const inspected = inspectPartyConfirmAction({
                actionData: {
                    action: 'DIVIDEND',
                    params: {
                        TICK: request.asset,
                        DIVIDEND_TICK: dividendAsset,
                        AMOUNT: '0.1',
                    },
                },
                request,
                decodedAction: {
                    type: 'dividend',
                    asset: request.asset,
                    dividendAsset,
                    quantityPerUnit: request.quantity_per_unit,
                },
                transaction: { inputs: [], outputs: [] },
                protocol,
            });

            expect(inspected).toMatchObject({
                ok: true,
                decoded: {
                    details: expect.arrayContaining([
                        expect.objectContaining({
                            label: 'Holders of',
                            labelKey: 'party.confirm.holdersOf',
                            value: request.asset,
                        }),
                    ]),
                },
            });
            expect(decodedFacts({
                decoded: inspected.decoded,
                sentence: inspected.decoded.summary,
                kind: 'dividend',
            })).toEqual(expect.arrayContaining([
                expect.objectContaining({ label: 'Holders of', value: request.asset }),
            ]));
        });

        it('refuses a different decoded holder token', () => {
            const inspected = inspectPartyConfirmAction({
                actionData: { action: 'DIVIDEND', params: { TICK: request.asset } },
                request,
                decodedAction: {
                    type: 'dividend',
                    asset: 'FORGED',
                    dividendAsset,
                    quantityPerUnit: request.quantity_per_unit,
                },
                transaction: { inputs: [], outputs: [] },
                protocol,
            });

            expect(inspected).toMatchObject({
                ok: false,
                reason: expect.stringContaining('Holder token differs'),
            });
        });
    });

    describe.each(['counterparty', 'dogeparty'])('%s subasset issuance validation', (protocol) => {
        const request = {
            asset: 'PWCMKKQEWTZT.SUBYFDFG',
            quantity: 100n,
            divisible: false,
        };

        it('accepts a packed issuance decoded by the real protocol decoder', () => {
            const decodedAction = decodedSubassetIssuance(protocol, request.asset);
            expect(decodedAction).toMatchObject({
                type: 'issuance',
                asset: `A${SUBASSET_ID}`,
                subassetLongname: request.asset,
            });

            const inspected = inspectPartyConfirmAction({
                actionData: { action: 'ISSUE', params: { TICK: request.asset } },
                request,
                decodedAction,
                transaction: { inputs: [], outputs: [] },
                protocol,
            });

            expect(inspected).toMatchObject({
                ok: true,
                decoded: {
                    summary: `Issue ${request.asset}`,
                    details: expect.arrayContaining([{ label: 'Token', value: request.asset }]),
                },
            });
        });

        it.each([
            ['child', { subassetLongname: 'PWCMKKQEWTZT.FORGED' }],
            ['parent', { subassetLongname: 'FORGED.SUBYFDFG' }],
            ['plain asset', { asset: 'PWCMKKQEWTZT', subassetLongname: undefined }],
        ])('refuses a forged %s', (_field, changes) => {
            const decodedAction = {
                ...decodedSubassetIssuance(protocol, request.asset),
                ...changes,
            };
            const inspected = inspectPartyConfirmAction({
                actionData: { action: 'ISSUE', params: { TICK: request.asset } },
                request,
                decodedAction,
                transaction: { inputs: [], outputs: [] },
                protocol,
            });

            expect(inspected).toMatchObject({
                ok: false,
                reason: expect.stringContaining('differs'),
            });
        });

        it('refuses a non-numeric decoded subasset id', () => {
            const inspected = inspectPartyConfirmAction({
                actionData: { action: 'ISSUE', params: { TICK: request.asset } },
                request,
                decodedAction: {
                    ...decodedSubassetIssuance(protocol, request.asset),
                    asset: 'PWCMKKQEWTZT',
                },
                transaction: { inputs: [], outputs: [] },
                protocol,
            });

            expect(inspected).toMatchObject({ ok: false });
        });
    });

    describe.each([
        {
            protocol: 'counterparty',
            network: 'testnet4',
            destination: 'mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW',
            destinationScript: p2pkh('69742826bdc4fddbf8b995f5d4b7fcc185b5b0b9'),
            dust: 330n,
        },
        {
            protocol: 'dogeparty',
            network: 'testnet',
            destination: 'nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi',
            destinationScript: p2pkh('2dec70d3b4a2da533de0a7377ffa3ae918412722'),
            dust: 1_000_000n,
        },
    ])('$protocol issuance ownership transfer', ({
        protocol, network, destination, destinationScript, dust,
    }) => {
        const request = {
            asset: 'PWFIXTURE', quantity: 0n, divisible: true,
            transfer_destination: destination,
        };
        const decodedAction = {
            type: 'issuance', asset: 'PWFIXTURE', quantity: 0n, divisible: true,
        };

        it('refuses a forged compose response that transfers ownership elsewhere', () => {
            const inspected = inspectPartyConfirmAction({
                actionData: { action: 'ISSUE', params: { TICK: 'PWFIXTURE', TRANSFER: destination } },
                request,
                decodedAction,
                transaction: { inputs: [], outputs: [
                    { scriptPubKey: p2pkh('01'.repeat(20)), value: dust },
                    { value: 0n, scriptPubKey: OP_RETURN },
                ] },
                protocol,
                network,
            });

            expect(inspected).toMatchObject({
                ok: false,
                reason: expect.stringContaining('Transfer destination differs'),
            });
            expect(partyConfirmMismatchError(inspected.reason)).toMatchObject({
                code: 'PARTY_CONFIRM_MISMATCH',
            });
        });

        it('accepts a compose response that transfers ownership as requested', () => {
            const inspected = inspectPartyConfirmAction({
                actionData: { action: 'ISSUE', params: { TICK: 'PWFIXTURE', TRANSFER: destination } },
                request,
                decodedAction,
                transaction: { inputs: [], outputs: [
                    { scriptPubKey: destinationScript, value: dust },
                    { value: 0n, scriptPubKey: OP_RETURN },
                ] },
                protocol,
                network,
            });

            expect(inspected).toMatchObject({
                ok: true,
                decoded: {
                    details: expect.arrayContaining([{ label: 'New owner', value: destination }]),
                },
            });
        });
    });

    it('refuses a Dogeparty reset composed as a plain issuance', () => {
        const inspected = inspectPartyConfirmAction({
            actionData: {
                action: 'ISSUE',
                params: { TICK: 'PWFIXTURE', MINT_SUPPLY: '15', RESET: '1' },
            },
            request: {
                asset: 'PWFIXTURE', quantity: 15n, divisible: false, reset: true,
            },
            decodedAction: {
                type: 'issuance', asset: 'PWFIXTURE', quantity: 15n,
                divisible: false, reset: false,
            },
            transaction: { inputs: [], outputs: [] },
            protocol: 'dogeparty',
            network: 'regtest',
        });

        expect(inspected).toMatchObject({
            ok: false,
            reason: expect.stringContaining('Supply reset differs'),
        });
        expect(partyConfirmMismatchError(inspected.reason)).toMatchObject({
            code: 'PARTY_CONFIRM_MISMATCH',
        });
    });

    describe('address comparison by locking-script identity', () => {
        const hash = '5a9dc204f5df1db272de8d307301a6880358755d';
        const walletAddress = 'mon66XdnaT3DCVKu61MjEoXgmGs5UbZBXy';
        const protocolAlias = 'ncTJ4kEMzoxxqMc58r2ND45G2HNxpMSHFB';

        it('accepts Dogeparty regtest aliases and displays the form encoding', () => {
            const inspected = inspectPartyConfirmAction({
                actionData: {
                    action: 'ISSUE',
                    params: { TICK: 'PWFIXTURE', TRANSFER: walletAddress },
                },
                request: {
                    asset: 'PWFIXTURE', quantity: 0n, divisible: true,
                    transfer_destination: protocolAlias,
                },
                decodedAction: {
                    type: 'issuance', asset: 'PWFIXTURE', quantity: 0n, divisible: true,
                },
                transaction: { inputs: [], outputs: [
                    { scriptPubKey: p2pkh(hash), value: 1_000_000n },
                    { value: 0n, scriptPubKey: OP_RETURN },
                ] },
                protocol: 'dogeparty',
                network: 'regtest',
            });

            expect(inspected).toMatchObject({
                ok: true,
                decoded: {
                    details: expect.arrayContaining([
                        { label: 'New owner', value: walletAddress },
                    ]),
                },
            });
        });

        it('refuses a Dogeparty alias with a different hash160', () => {
            const inspected = inspectPartyConfirmAction({
                actionData: {
                    action: 'ISSUE',
                    params: { TICK: 'PWFIXTURE', TRANSFER: walletAddress },
                },
                request: {
                    asset: 'PWFIXTURE', quantity: 0n, divisible: true,
                    transfer_destination: protocolAlias,
                },
                decodedAction: {
                    type: 'issuance', asset: 'PWFIXTURE', quantity: 0n, divisible: true,
                },
                transaction: { inputs: [], outputs: [
                    { scriptPubKey: p2pkh('01'.repeat(20)), value: 1_000_000n },
                    { value: 0n, scriptPubKey: OP_RETURN },
                ] },
                protocol: 'dogeparty',
                network: 'regtest',
            });

            expect(inspected).toMatchObject({
                ok: false,
                reason: expect.stringContaining('Transfer destination differs'),
            });
        });

        it('accepts dispenser address aliases and displays the form encoding', () => {
            const inspected = inspectPartyConfirmAction({
                actionData: {
                    action: 'DISPENSER',
                    params: { GET_ADDRESS: walletAddress, ORACLE_ADDRESS: walletAddress },
                },
                request: {
                    asset: 'PWFIXTURE', give_quantity: 1n, escrow_quantity: 2n,
                    mainchainrate: 3n, status: 1,
                    open_address: protocolAlias, oracle_address: protocolAlias,
                },
                decodedAction: {
                    type: 'dispenser', asset: 'PWFIXTURE', giveQuantity: 1n,
                    escrowQuantity: 2n, mainchainRate: 3n, status: 1,
                    actionAddress: walletAddress, oracleAddress: walletAddress,
                },
                transaction: { inputs: [], outputs: [] },
            });

            expect(inspected).toMatchObject({
                ok: true,
                decoded: {
                    details: expect.arrayContaining([
                        { label: 'Oracle', value: walletAddress },
                    ]),
                },
            });
        });

        it.each([
            ['DETACH', { utxo: OUTPOINT, destination: protocolAlias }],
            ['MOVETOUTXO', {
                utxo: OUTPOINT, destination: protocolAlias, utxo_value: 1200n,
            }],
        ])('accepts %s destination aliases and displays the form encoding', (action, request) => {
            const inspected = inspectPartyConfirmAction({
                actionData: { action, params: { UTXO: OUTPOINT, DESTINATION: walletAddress } },
                request,
                decodedAction: {
                    type: action === 'DETACH' ? 'detach' : 'movetoutxo',
                    ...(action === 'MOVETOUTXO' ? { source: OUTPOINT } : {}),
                    destination: walletAddress,
                },
                transaction: {
                    inputs: [{ txid: TXID, vout: 2 }],
                    outputs: action === 'MOVETOUTXO'
                        ? [{ address: walletAddress, value: 1200n }]
                        : [],
                },
            });

            expect(inspected).toMatchObject({
                ok: true,
                decoded: {
                    details: expect.arrayContaining([
                        expect.objectContaining({
                            label: 'Destination address',
                            value: walletAddress,
                        }),
                    ]),
                },
            });
        });

        it.each([
            {
                name: 'mainnet Dogecoin P2PKH',
                address: dogepartyScriptAddress(p2pkh(hash), 'mainnet'),
                other: dogepartyScriptAddress(p2pkh('02'.repeat(20)), 'mainnet'),
            },
            {
                name: 'mainnet Bitcoin bech32',
                address: counterpartyScriptAddress(P2WPKH, 'mainnet'),
                other: counterpartyScriptAddress(
                    Uint8Array.from([0, 20, ...new Uint8Array(20).fill(2)]),
                    'mainnet',
                ),
            },
        ])('keeps $name addresses restricted to the same script', ({ address, other }) => {
            const matching = inspectPartyConfirmAction({
                actionData: { action: 'DETACH', params: { UTXO: OUTPOINT, DESTINATION: address } },
                request: { utxo: OUTPOINT, destination: address },
                decodedAction: { type: 'detach', destination: address },
                transaction: { inputs: [{ txid: TXID, vout: 2 }], outputs: [] },
            });
            const different = inspectPartyConfirmAction({
                actionData: { action: 'DETACH', params: { UTXO: OUTPOINT, DESTINATION: address } },
                request: { utxo: OUTPOINT, destination: address },
                decodedAction: { type: 'detach', destination: other },
                transaction: { inputs: [{ txid: TXID, vout: 2 }], outputs: [] },
            });

            expect(matching).toMatchObject({ ok: true });
            expect(different).toMatchObject({
                ok: false,
                reason: expect.stringContaining('Destination address differs'),
            });
        });

        it('refuses the same hash160 under a different address type', () => {
            const p2pkhAddress = dogepartyScriptAddress(p2pkh(hash), 'mainnet');
            const p2shAddress = dogepartyScriptAddress(p2sh(hash), 'mainnet');
            const inspected = inspectPartyConfirmAction({
                actionData: {
                    action: 'DETACH',
                    params: { UTXO: OUTPOINT, DESTINATION: p2pkhAddress },
                },
                request: { utxo: OUTPOINT, destination: p2pkhAddress },
                decodedAction: { type: 'detach', destination: p2shAddress },
                transaction: { inputs: [{ txid: TXID, vout: 2 }], outputs: [] },
            });

            expect(inspected).toMatchObject({
                ok: false,
                reason: expect.stringContaining('Destination address differs'),
            });
        });
    });

    it('refuses an attach whose selected output is OP_RETURN before signing', () => {
        const inspected = inspectPartyConfirmAction({
            actionData: { action: 'ATTACH', params: { TICK: 'PWTOKEN', AMOUNT: '5' } },
            request: { asset: 'PWTOKEN', quantity: 500_000_000n },
            decodedAction: {
                type: 'attach', asset: 'PWTOKEN', quantity: 500_000_000n, destinationVout: 0,
            },
            transaction: { inputs: [], outputs: [
                { value: 0n, scriptPubKey: OP_RETURN },
                { value: 1000n, scriptPubKey: P2WPKH },
            ] },
            network: 'regtest',
        });

        expect(inspected).toMatchObject({
            ok: false,
            reason: 'The attach destination is a data output and cannot hold attached assets.',
        });
        const refusal = partyConfirmMismatchError(inspected.reason);
        expect(refusal).toMatchObject({
            name: 'ApproveRefusalError',
            message: 'The attach destination is a data output and cannot hold attached assets.',
        });
        expect(submitFailureMessage(refusal)).toBe(
            'The attach destination is a data output and cannot hold attached assets. Nothing was signed.',
        );
    });

    it('keeps the neutral status unless attach validity was verified', () => {
        const report = withPartyComposeValidationReport(null, {
            decoded: { summary: 'Attach 5 PWTOKEN to a UTXO' },
        });

        render(<ConfirmStandard status={confirmStatus({ report })} />);

        expect(screen.getByTestId('confirm-status')).toHaveTextContent(
            'Not checked with the network, so it may still fail.',
        );
        expect(screen.getByTestId('confirm-status')).not.toHaveTextContent(
            'Checked: this will go through.',
        );
    });

    it('binds a composed protocol mismatch into the existing PSBT tamper check', async () => {
        const fixture = JSON.parse(readFileSync(
            join(fixtures, 'counterparty', 'compose', 'fairmint.json'),
            'utf8',
        )).response;
        const previous = JSON.parse(readFileSync(
            join(fixtures, 'dogeparty', 'getrawtransaction-order.json'),
            'utf8',
        )).response;
        const fetch = async (input) => {
            const url = new URL(String(input));
            let body = fixture;
            if (url.pathname.includes('/v2/bitcoin/transactions/')) body = previous;
            if (url.pathname.endsWith('/fairminters')) body = { result: [{
                asset: 'A3793747008166936717', price: 100_000_000, status: 'open',
                asset_info: { divisible: true },
            }] };
            return new Response(JSON.stringify(body), {
                status: 200,
                headers: { 'content-type': 'application/json' },
            });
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
