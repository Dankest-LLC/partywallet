// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// @vitest-environment node

import { describe, expect, it } from 'vitest';

import {
    freewalletLinkSchemes,
    parseFreewalletLink,
} from '../../../../packages/party/src/links/freewalletLinks.js';

const BTC_ADDRESS = '1Donatet2LrNpuWByAnH8gc9Wh9zSzZuLC';
const DOGE_ADDRESS = 'DDonateSk9p1NNwH4dur1Kev3YvSv349hQ';

describe('parseFreewalletLink', () => {
    it('exports every routable FreeWallet and DogeWallet scheme', () => {
        expect(freewalletLinkSchemes).toEqual([
            'counterparty',
            'dogeparty',
            'freewallet',
            'dogewallet',
        ]);
    });

    it.each([
        [`bitcoin:${BTC_ADDRESS}`, {
            kind: 'payment', protocol: 'bitcoin', chainFamily: 'bitcoin', address: BTC_ADDRESS,
        }],
        [`bitcoin:${BTC_ADDRESS}?amount=1.23456789`, {
            kind: 'payment', protocol: 'bitcoin', chainFamily: 'bitcoin', address: BTC_ADDRESS,
            amount: '1.23456789',
        }],
        [`bitcoin:${BTC_ADDRESS}?amount=1.23456789&message=test`, {
            kind: 'payment', protocol: 'bitcoin', chainFamily: 'bitcoin', address: BTC_ADDRESS,
            amount: '1.23456789', message: 'test',
        }],
        [`counterparty:${BTC_ADDRESS}`, {
            kind: 'payment', protocol: 'counterparty', chainFamily: 'bitcoin', address: BTC_ADDRESS,
        }],
        [`counterparty:${BTC_ADDRESS}?amount=1.23456789`, {
            kind: 'payment', protocol: 'counterparty', chainFamily: 'bitcoin', address: BTC_ADDRESS,
            amount: '1.23456789',
        }],
        [`counterparty:${BTC_ADDRESS}?amount=1.23456789&asset=XCP`, {
            kind: 'payment', protocol: 'counterparty', chainFamily: 'bitcoin', address: BTC_ADDRESS,
            amount: '1.23456789', asset: 'XCP',
        }],
        [`counterparty:${BTC_ADDRESS}?amount=1.23456789&asset=XCP&memo=test`, {
            kind: 'payment', protocol: 'counterparty', chainFamily: 'bitcoin', address: BTC_ADDRESS,
            amount: '1.23456789', asset: 'XCP', memo: 'test',
        }],
        [`counterparty:${BTC_ADDRESS}?amount=1.23456789&asset=XCP&message=test`, {
            kind: 'payment', protocol: 'counterparty', chainFamily: 'bitcoin', address: BTC_ADDRESS,
            amount: '1.23456789', asset: 'XCP', message: 'test',
        }],
        ['counterparty:?action=sign&message=test', { kind: 'sign', message: 'test' }],
        [
            'counterparty:?action=sign&message=test&icon=https%3A%2F%2Ftokenscan.io%2Ficon%2FCOINDADDY.png&callback=http%3A%2F%2Fdev.authparty.io%2Fapi%2Fv1%2Fauthorize_login%3Fprovider%3D005f15c462fe3eb536c4bec5fef42c%26modal_id%3DbemghXSwNXxhqzd',
            { kind: 'sign', message: 'test', icon: 'https://tokenscan.io/icon/COINDADDY.png' },
        ],
        ['counterparty:?action=broadcast&message=Some%20Message', {
            kind: 'broadcast', message: 'Some Message',
        }],
        ['counterparty:?action=signtx&tx=your-unsigned-transaction-here', {
            kind: 'signTransaction', tx: 'your-unsigned-transaction-here',
        }],
        [
            "freewallet:?action=import&device=trezor&data=%7B%2244'/0'/0'%7C0%22:%221EMV8Xz6odQrjzRExPiTZrLcFDZ3fr3Viu%22,%2244'/0'/0'%7C1%22:%221PMRoTp11MLPmayCDSkpdhD9JqCp85ZLug%22%7D",
            { kind: 'unknown' },
        ],
    ])('handles the FreeWallet example %s', (link, expected) => {
        expect(parseFreewalletLink(link)).toEqual(expected);
    });

    it.each([
        ['dogecoin', 'dogecoin'],
        ['dogeparty', 'dogecoin'],
    ])('parses %s payments for the DogeWallet family', (protocol, chainFamily) => {
        expect(parseFreewalletLink(
            `${protocol}:${DOGE_ADDRESS}?amount=1.23456789&asset=XDP&memo=test&message=hello`,
        )).toEqual({
            kind: 'payment',
            protocol,
            chainFamily,
            address: DOGE_ADDRESS,
            amount: '1.23456789',
            asset: 'XDP',
            memo: 'test',
            message: 'hello',
        });
    });

    it.each([
        ['freewallet', 'counterparty', BTC_ADDRESS, 'XCP'],
        ['dogewallet', 'dogeparty', DOGE_ADDRESS, 'XDP'],
    ])('parses %s exactly like %s', (alias, canonical, address, asset) => {
        for (const suffix of [
            `${address}?amount=1&asset=${asset}&memo=test&message=hello`,
            '?action=sign&message=test',
            '?action=broadcast&message=test',
            '?action=signtx&tx=00',
        ]) {
            const aliasIntent = parseFreewalletLink(`${alias}:${suffix}`);
            const canonicalIntent = parseFreewalletLink(`${canonical}:${suffix}`);
            expect(aliasIntent).toEqual(canonicalIntent?.kind === 'payment'
                ? { ...canonicalIntent, protocol: alias }
                : canonicalIntent);
        }
    });

    it('returns unknown for the unsupported FreeWallet hardware import action', () => {
        expect(parseFreewalletLink(
            'freewallet:?action=import&device=trezor&network=mainnet&data=x',
        )).toEqual({ kind: 'unknown' });
    });

    it('preserves labels and HTTPS sign-in fields without parsing amounts as numbers', () => {
        expect(parseFreewalletLink(
            `BITCOIN:${BTC_ADDRESS}?amount=0001.2300&label=Donation+address`,
        )).toEqual({
            kind: 'payment',
            protocol: 'bitcoin',
            chainFamily: 'bitcoin',
            address: BTC_ADDRESS,
            amount: '0001.2300',
            label: 'Donation address',
        });
        expect(parseFreewalletLink(
            `counterparty:${BTC_ADDRESS}?action=sign&message=hello&callback=https%3A%2F%2Fexample.com%2Flogin&icon=data%3Aimage%2Fpng%2Cx`,
        )).toEqual({
            kind: 'sign',
            message: 'hello',
            callback: 'https://example.com/login',
            icon: 'data:image/png,x',
            address: BTC_ADDRESS,
        });
    });

    it.each([
        ['percent-encoded LF', 'first%0Asecond', 'first\nsecond'],
        ['percent-encoded CRLF', 'first%0D%0Asecond', 'first\r\nsecond'],
        ['literal LF', 'first\nsecond', 'first\nsecond'],
        ['edge spaces and breaks trimmed like FreeWallet, internal CRLF and LF kept', '%20%0A%20first%0D%0Asecond%0Athird%20%0D%0A', 'first\r\nsecond\nthird'],
    ])('preserves %s in sign messages', (_case, encoded, expected) => {
        expect(parseFreewalletLink(
            `counterparty:?action=sign&message=${encoded}`,
        )).toEqual({ kind: 'sign', message: expected });
    });

    it.each([
        [null],
        [42],
        [''],
        ['not a link'],
        ['litecoin:LZMFVnK4qvD2sJH8ruXQ8R3GSFtGXJ8J3M'],
        ['https://example.com'],
        ['bitcoin:'],
        ['bitcoin:not-an-address'],
        [`bitcoin:${DOGE_ADDRESS}`],
        [`dogecoin:${BTC_ADDRESS}`],
        [`bitcoin:${BTC_ADDRESS}?amount=-1`],
        [`bitcoin:${BTC_ADDRESS}?amount=.5`],
        [`bitcoin:${BTC_ADDRESS}?amount=1e3`],
        [`bitcoin:${BTC_ADDRESS}?amount=Infinity`],
        [`bitcoin:${BTC_ADDRESS}?amount=1&amount=2`],
        [`bitcoin:${BTC_ADDRESS}?message=%E0%A4%A`],
        ['counterparty:?action=sign&address=not-an-address'],
    ])('rejects malformed or unsupported input %#', (input) => {
        expect(parseFreewalletLink(input)).toBeNull();
    });

    it.each([
        'http://example.com/login',
        'ftp://example.com/login',
        'javascript:alert(1)',
        'data:text/plain,login',
        'https://user:pass@example.com/login',
        'https://example.com/login#done',
        'https://example.com/a b',
        'https://example.com/a\tb',
        'https://example.com/a\\b',
        'https:///login',
        `https://example.com/${'a'.repeat(2049)}`,
        '//example.com/login',
        'not a URL',
    ])('drops the non-HTTPS callback %s', (callback) => {
        const link = `counterparty:?action=sign&message=test&callback=${encodeURIComponent(callback)}`;
        expect(parseFreewalletLink(link)).toEqual({ kind: 'sign', message: 'test' });
    });

    it('accepts common Bitcoin address shapes and rejects mixed-case bech32', () => {
        const lower = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq';
        const upper = lower.toUpperCase();
        expect(parseFreewalletLink(`bitcoin:${lower}`)?.address).toBe(lower);
        expect(parseFreewalletLink(`counterparty:${upper}`)?.address).toBe(upper);
        expect(parseFreewalletLink(`bitcoin:${lower.slice(0, 8)}R${lower.slice(9)}`)).toBeNull();
    });
});
