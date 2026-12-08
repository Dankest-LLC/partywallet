// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// @vitest-environment node

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { registry as registryLib } from '@xchain-wallet/core';

import { deepLinkRoute } from '../../../../packages/desktop/renderer/deepLinkRoute.js';
import {
    advanceFreewalletFormPrefillView,
    nextFreewalletFormPrefill,
} from '../../../../packages/party/src/links/freewalletFormPrefill.js';

const registry = registryLib.defaultRegistry();
const BTC_ADDRESS = '1Donatet2LrNpuWByAnH8gc9Wh9zSzZuLC';
const SHELL_FILES = Object.freeze({
    web: '../../../../packages/web/src/App.jsx',
    extension: '../../../../packages/extension/src/popup/App.jsx',
    desktop: '../../../../packages/desktop/renderer/App.jsx',
});

function route(link) {
    return deepLinkRoute(link, registry);
}

describe.each(Object.entries(SHELL_FILES))('%s FreeWallet form prefill wiring', (_shell, sourcePath) => {
    it.each([
        [
            `freewallet:${BTC_ADDRESS}?action=sign&message=sign-me`,
            'sign-message',
            { prefill: { message: 'sign-me', address: BTC_ADDRESS, chainFamily: 'bitcoin' } },
        ],
        [
            'dogewallet:?action=broadcast&message=broadcast-me',
            'broadcast',
            { initialMessage: 'broadcast-me' },
        ],
        [
            'freewallet:?action=signtx&tx=deadbeef',
            'sign-psbt',
            { initialPsbt: 'deadbeef' },
        ],
    ])('maps %s to filled %s props', (link, view, props) => {
        expect(nextFreewalletFormPrefill(route(link), null)).toEqual({
            sequence: 1,
            view,
            props,
        });
    });

    it('calls the shared adapter and passes all three form props', () => {
        const source = readFileSync(new URL(sourcePath, import.meta.url), 'utf8');
        expect(source).toContain('nextFreewalletFormPrefill');
        expect(source).toContain('advanceFreewalletFormPrefillView');
        if (_shell === 'web') {
            expect(source).toMatch(/freewalletFormPrefillRef\.current\s*=\s*nextFreewalletFormPrefill\([\s\S]{0,100}route/);
            expect(source).toMatch(/freewalletFormPrefillRef\.current\s*=\s*advanceFreewalletFormPrefillView/);
            expect(source).toContain('[unlockedView, sendLinkSeq]');
        } else {
            expect(source).toMatch(/setFreewalletFormPrefill\(\(previous\)\s*=>[\s\S]{0,100}nextFreewalletFormPrefill\(route, previous\)\)/);
            expect(source).toMatch(/setFreewalletFormPrefill\(\(previous\)\s*=>[\s\S]{0,100}advanceFreewalletFormPrefillView\(previous, unlockedView\)[\s\S]{0,20}\)/);
            expect(source).toContain('[unlockedView, freewalletFormPrefill?.sequence]');
        }
        expect(source).toContain('prefill={freewalletSignMessageProps?.prefill}');
        expect(source).toContain('initialMessage={freewalletBroadcastProps?.initialMessage}');
        expect(source).toContain('initialPsbt={freewalletPsbtProps?.initialPsbt || scannedPsbt || undefined}');
    });
});

it('keeps the web FreeWallet adapter out of the initial bundle', () => {
    const source = readFileSync(new URL(SHELL_FILES.web, import.meta.url), 'utf8');

    expect(source).not.toMatch(/import\s*\{[^}]*nextFreewalletFormPrefill[^}]*\}\s*from/s);
    expect(source).toContain("await import('../../party/src/links/freewalletFormPrefill.js')");
});

describe('FreeWallet route safety and replacement', () => {
    it.each([
        ['percent-encoded LF', 'first%0Asecond', 'first\nsecond'],
        ['percent-encoded CRLF', 'first%0D%0Asecond', 'first\r\nsecond'],
        ['literal LF', 'first\nsecond', 'first\nsecond'],
        ['edge spaces and breaks trimmed like FreeWallet, internal CRLF and LF kept', '%20%0A%20first%0D%0Asecond%0Athird%20%0D%0A', 'first\r\nsecond\nthird'],
    ])('keeps %s byte-exact through the sign prefill', (_case, encoded, expected) => {
        const prefill = nextFreewalletFormPrefill(
            route(`counterparty:?action=sign&message=${encoded}`),
            null,
        );

        expect(prefill.props.prefill.message).toBe(expected);
    });

    it('replaces an earlier form payload and advances the remount sequence', () => {
        const first = nextFreewalletFormPrefill(
            route('counterparty:?action=broadcast&message=first'),
            null,
        );
        expect(nextFreewalletFormPrefill(
            route('counterparty:?action=broadcast&message=second'),
            first,
        )).toEqual({
            sequence: 2,
            view: 'broadcast',
            props: { initialMessage: 'second' },
        });
    });

    it('clears a prefill after its form was shown and navigation leaves', () => {
        const pending = nextFreewalletFormPrefill(
            route('counterparty:?action=sign&message=one-use'),
            null,
        );
        const shown = advanceFreewalletFormPrefillView(pending, 'sign-message');

        expect(shown).toEqual({ ...pending, wasShown: true });
        expect(advanceFreewalletFormPrefillView(shown, 'home')).toBeNull();
    });

    it('keeps a prefill while its form waits behind unlock or launch hold', () => {
        const pending = nextFreewalletFormPrefill(
            route('counterparty:?action=broadcast&message=after-unlock'),
            null,
        );

        expect(advanceFreewalletFormPrefillView(pending, 'home')).toBe(pending);
        expect(advanceFreewalletFormPrefillView(pending, 'unlock')).toBe(pending);
    });

    it('clears a pending prefill when a newer non-FreeWallet route arrives', () => {
        const pending = nextFreewalletFormPrefill(
            route('counterparty:?action=broadcast&message=stale'),
            null,
        );

        expect(nextFreewalletFormPrefill({ view: 'receive' }, pending)).toBeNull();
    });

    it('hardens sign and broadcast control characters before form state', () => {
        const control = String.fromCharCode(0);
        for (const action of ['sign', 'broadcast']) {
            const routed = route(`counterparty:?action=${action}&message=${encodeURIComponent(`before${control}after`)}`);
            const message = action === 'sign'
                ? routed.signMessagePrefill.message
                : routed.broadcastPrefill.message;
            expect(message).not.toContain(control);
            expect(message).toContain('before');
            expect(message).toContain('after');
        }
    });

    it.each([
        ['bitcoin', 'bitcoin'],
        ['counterparty', 'bitcoin'],
        ['freewallet', 'bitcoin'],
        ['dogecoin', 'dogecoin'],
        ['dogeparty', 'dogecoin'],
        ['dogewallet', 'dogecoin'],
    ])('preserves the %s action scheme family for chain selection', (scheme, chainFamily) => {
        const prefill = nextFreewalletFormPrefill(
            route(`${scheme}:?action=sign&message=family`),
            null,
        );
        expect(prefill.props.prefill).toEqual({
            message: 'family',
            address: undefined,
            chainFamily,
        });
    });

    it.each([
        'counterparty:?bad-query',
        'counterparty:?action=unknown&message=nope',
    ])('keeps malformed or unknown links on the invalid-link route', (link) => {
        expect(route(link)).toEqual({
            view: 'deep-link-error',
            message: 'This link is invalid or unsupported.',
        });
    });

    it('carries only the validated callback href, while icon stops at the route boundary', () => {
        const routed = route(
            'counterparty:?action=sign&message=login&icon=https%3A%2F%2Fexample.com%2Fi.png&callback=https%3A%2F%2Fexample.com%2Fdone',
        );
        expect(routed.callbackConfirmation).toEqual({
            url: 'https://example.com/done',
            method: 'POST',
            required: true,
        });
        expect(nextFreewalletFormPrefill(routed, null).props).toEqual({
            prefill: {
                message: 'login',
                address: undefined,
                chainFamily: 'bitcoin',
                callback: 'https://example.com/done',
            },
        });
    });
});
