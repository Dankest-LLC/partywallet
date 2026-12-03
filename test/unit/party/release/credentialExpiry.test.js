// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';

import {
    assess,
    assessOne,
} from '../../../../tools/release/credential-expiry.mjs';

const PRIMARY = 'A'.repeat(40);
const SUBKEY = 'B'.repeat(40);
const KEY_FILE = './tools/release/release-signing-key.asc';
const NOW = new Date('2026-12-02T00:00:00Z');

function row(overrides = {}) {
    return {
        id: 'TEST-NEVER',
        what: 'a never-expiring test key',
        expires: 'never',
        reviewBy: '2027-12-02T00:00:00Z',
        verifyFrom: KEY_FILE,
        fingerprint: PRIMARY,
        signingSubkey: SUBKEY,
        breaks: 'nothing, it is a fixture',
        ...overrides,
    };
}

function gpgOutput(expiry = '') {
    return [
        `pub:u:255:22:0000000000000001:1785990546:${expiry}::u:::cSC`,
        `fpr:::::::::${PRIMARY}:`,
        `sub:u:255:22:0000000000000002:1785990555:${expiry}:::::s`,
        `fpr:::::::::${SUBKEY}:`,
        '',
    ].join('\n');
}

describe('PartyWallet never-expiring credential reviews', () => {
    it('measures a non-expiring key and keeps a future review current', () => {
        const finding = assessOne(row(), NOW, 60, {
            requireMeasured: true,
            run: () => gpgOutput(),
        });

        expect(finding).toMatchObject({
            state: 'current',
            measured: true,
            review: true,
            days: 365,
        });
    });

    it('reports drift when a key declared never carries an expiry', () => {
        const finding = assessOne(row(), NOW, 60, {
            run: () => gpgOutput(1_893_456_000),
        });

        expect(finding).toMatchObject({ state: 'drift', measured: true, review: true });
        expect(finding.detail).toContain('declares never but');
        expect(finding.detail).toContain('2030-01-01T00:00:00.000Z');
    });

    it.each([undefined, 'not-a-date'])(
        'treats a missing or unparseable reviewBy (%s) as a code 2 config finding',
        (reviewBy) => {
            const result = assess({
                policy: { renewalLeadDays: 60 },
                credentials: [row({ reviewBy })],
            }, NOW);

            expect(result.code).toBe(2);
            expect(result.findings[0]).toMatchObject({ state: 'config' });
            expect(result.findings[0].detail).toContain('reviewBy');
        },
    );

    it('reports a past reviewBy as overdue', () => {
        const finding = assessOne(row({ reviewBy: '2026-12-01T00:00:00Z' }), NOW, 60, {
            run: () => gpgOutput(),
        });

        expect(finding).toMatchObject({
            state: 'expired',
            measured: true,
            review: true,
            days: -1,
        });
    });

    it('keeps an absent key unmeasured under strict measurement', () => {
        const finding = assessOne(row({
            verifyFrom: '/nonexistent/partywallet-test-key.asc',
        }), NOW, 60, { requireMeasured: true });

        expect(finding).toMatchObject({
            state: 'unmeasured',
            measured: false,
            review: true,
        });
        expect(finding.reason).toContain('not present');
    });

    it('leaves real-date finding shapes unchanged', () => {
        const finding = assessOne({
            ...row(),
            expires: '2028-01-01T00:00:00Z',
            verifyFrom: '/nonexistent/partywallet-test-key.asc',
        }, NOW, 60);

        expect(finding.state).toBe('current');
        expect(finding).not.toHaveProperty('review');
    });
});
