// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { base58check } from '@scure/base';
import { sha256 } from '@noble/hashes/sha2';
import {
    mergeDuplicates,
    parseSendCsv,
} from '../../../../packages/core/src/flows/largeMultiSend/parseSendCsv.js';

const ADDRESS_A = '1FWDonkMbC6hL64JiysuggHnUAw2CKWszs';
const ADDRESS_B = '1BoatSLRHtKNngkdXEeobR76b53LETtpyT';
const REGTEST_ADDRESS = 'bcrt1qw508d6qejxtdg4y5r3zarvary0c5xw7kygt080';
const CHAIN = { coin: 'bitcoin', network: 'mainnet' };
const OPTIONS = {
    chain: CHAIN,
    defaultTick: 'xch',
    divisibilityByTick: { XCH: 2, ALT: 4 },
};
const encodeMainnetAddress = base58check(sha256);

function generatedAddress(index) {
    const payload = new Uint8Array(21);
    for (let byte = 0; byte < 4; byte += 1) {
        payload[20 - byte] = (index >>> (byte * 8)) & 0xff;
    }
    return encodeMainnetAddress.encode(payload);
}

describe('parseSendCsv', () => {
    it('parses address,amount rows with the default token', () => {
        const parsed = parseSendCsv(`${ADDRESS_A},1.25\n${ADDRESS_B},2`, OPTIONS);

        expect(parsed).toEqual({
            rows: [
                { line: 1, address: ADDRESS_A, tick: 'XCH', amount: '1.25' },
                { line: 2, address: ADDRESS_B, tick: 'XCH', amount: '2' },
            ],
            invalid: [],
            duplicates: [],
            totals: { XCH: '3.25' },
        });
    });

    it('parses address,tick,amount rows and totals each token exactly', () => {
        const parsed = parseSendCsv([
            `${ADDRESS_A},xch,9007199254740993.01`,
            `${ADDRESS_B},ALT,0.0009`,
            `${ADDRESS_A},alt,0.0001`,
        ].join('\n'), OPTIONS);

        expect(parsed.invalid).toEqual([]);
        expect(parsed.rows.map(({ tick, amount }) => ({ tick, amount }))).toEqual([
            { tick: 'XCH', amount: '9007199254740993.01' },
            { tick: 'ALT', amount: '0.0009' },
            { tick: 'ALT', amount: '0.0001' },
        ]);
        expect(parsed.totals).toEqual({ XCH: '9007199254740993.01', ALT: '0.0010' });
    });

    it('handles a BOM, case-insensitive header, CRLF, quoted cells, blank lines, and trailing commas', () => {
        const text = `\uFEFF"AdDrEsS","tick","amount",\r\n\r\n`
            + `"${ADDRESS_A}","xch","1.20",\r\n`
            + `"${ADDRESS_B}","ALT","2.0000",,,\r\n`;

        expect(parseSendCsv(text, OPTIONS)).toEqual({
            rows: [
                { line: 3, address: ADDRESS_A, tick: 'XCH', amount: '1.20' },
                { line: 4, address: ADDRESS_B, tick: 'ALT', amount: '2.0000' },
            ],
            invalid: [],
            duplicates: [],
            totals: { XCH: '1.20', ALT: '2.0000' },
        });
    });

    it('reports wrong-network addresses and over-precise amounts by physical line', () => {
        const parsed = parseSendCsv([
            'address,tick,amount',
            `${REGTEST_ADDRESS},XCH,1`,
            `${ADDRESS_A},XCH,1.001`,
            `${ADDRESS_B},ALT,1.0000`,
        ].join('\n'), OPTIONS);

        expect(parsed.rows).toEqual([
            { line: 4, address: ADDRESS_B, tick: 'ALT', amount: '1.0000' },
        ]);
        expect(parsed.invalid).toEqual([
            { line: 2, reason: 'Address is for a different network.' },
            { line: 3, reason: 'XCH supports at most 2 decimal places.' },
        ]);
        expect(parsed.totals).toEqual({ ALT: '1.0000' });
    });

    it('reports malformed shapes, missing defaults, unavailable divisibility, and non-positive amounts', () => {
        const parsed = parseSendCsv([
            `${ADDRESS_A}`,
            `${ADDRESS_A},1`,
            `${ADDRESS_A},NOPE,1`,
            `${ADDRESS_A},XCH,0`,
            `${ADDRESS_A},XCH,-1`,
        ].join('\n'), { ...OPTIONS, defaultTick: '' });

        expect(parsed.rows).toEqual([]);
        expect(parsed.invalid.map(({ line }) => line)).toEqual([1, 2, 3, 4, 5]);
        expect(parsed.invalid.map(({ reason }) => reason)).toEqual([
            'Expected address,amount or address,tick,amount; found 1 values.',
            'Token is required.',
            'No divisibility is available for NOPE.',
            'Amount must be greater than zero.',
            'Amount must be a positive decimal.',
        ]);
        expect(parsed.totals).toEqual({});
    });

    it('groups duplicates by canonical address and token, then merges into the first row', () => {
        const parsed = parseSendCsv([
            `${ADDRESS_A},XCH,1.20`,
            `${ADDRESS_B},XCH,3`,
            `${ADDRESS_A},xch,2.3`,
            `${ADDRESS_A},ALT,4`,
            `${ADDRESS_A},XCH,0.50`,
        ].join('\n'), OPTIONS);

        expect(parsed.duplicates).toEqual([
            { address: ADDRESS_A, tick: 'XCH', lines: [1, 3, 5] },
        ]);
        expect(parsed.totals).toEqual({ XCH: '7.00', ALT: '4' });

        const merged = mergeDuplicates(parsed);
        expect(merged.rows).toEqual([
            { line: 1, address: ADDRESS_A, tick: 'XCH', amount: '4.00' },
            { line: 2, address: ADDRESS_B, tick: 'XCH', amount: '3' },
            { line: 4, address: ADDRESS_A, tick: 'ALT', amount: '4' },
        ]);
        expect(merged.duplicates).toEqual([]);
        expect(merged.totals).toEqual({ XCH: '7.00', ALT: '4' });
        expect(parsed.rows).toHaveLength(5);
    });

    it('parses 17,000 generated rows in under one second', () => {
        const text = Array.from({ length: 17_000 }, (_, index) => (
            `${generatedAddress(index)},XCH,${index % 100}.01`
        )).join('\n');
        const started = performance.now();
        const parsed = parseSendCsv(text, OPTIONS);
        const elapsed = performance.now() - started;

        expect(parsed.rows).toHaveLength(17_000);
        expect(parsed.invalid).toEqual([]);
        expect(parsed.duplicates).toEqual([]);
        expect(parsed.totals).toEqual({ XCH: '841670.00' });
        expect(elapsed).toBeLessThan(1000);
    });
});
