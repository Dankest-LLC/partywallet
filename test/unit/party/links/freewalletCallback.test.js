// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// @vitest-environment node

import { describe, expect, it, vi } from 'vitest';

import {
    FREEWALLET_CALLBACK_BODY_MAX_BYTES,
    buildFreewalletCallbackBody,
    createPendingFreewalletCallback,
    parseFreewalletCallback,
    sendFreewalletCallback,
} from '../../../../packages/party/src/links/freewalletCallback.js';

const CALLBACK = 'https://callback.example:8443/finish?flow=1';
const FIELDS = Object.freeze({
    address: '1BoatSLRHtKNngkdXEeobR76b53LETtpyT',
    message: 'sign in & continue',
    signature: 'MEUCIQ+signed/value=',
});

describe('FreeWallet sign-in callback validation', () => {
    it('normalizes the href and exposes hostname plus a non-default port', () => {
        expect(parseFreewalletCallback('https://EXAMPLE.com:8443/a/../done?x=1')).toEqual({
            href: 'https://example.com:8443/done?x=1',
            host: 'example.com:8443',
        });
    });

    it.each([
        ['http', 'http://example.com/done'],
        ['ftp', 'ftp://example.com/done'],
        ['javascript', 'javascript:alert(1)'],
        ['data', 'data:text/plain,done'],
        ['credentials', 'https://user:pass@example.com/done'],
        ['fragment', 'https://example.com/done#result'],
        ['space', 'https://example.com/a b'],
        ['tab', 'https://example.com/a\tb'],
        ['control', 'https://example.com/a\u0001b'],
        ['backslash', 'https://example.com\\done'],
        ['empty host', 'https:///done'],
        ['too long', `https://example.com/${'a'.repeat(2049)}`],
    ])('refuses %s callbacks', (_label, value) => {
        expect(parseFreewalletCallback(value)).toBeNull();
    });

    it('builds exactly three ordered form fields and enforces the byte cap', () => {
        expect(buildFreewalletCallbackBody(FIELDS)).toBe(
            'address=1BoatSLRHtKNngkdXEeobR76b53LETtpyT&message=sign+in+%26+continue&signature=MEUCIQ%2Bsigned%2Fvalue%3D',
        );
        expect(buildFreewalletCallbackBody({ ...FIELDS, extra: 'ignored' })).toBe(
            'address=1BoatSLRHtKNngkdXEeobR76b53LETtpyT&message=sign+in+%26+continue&signature=MEUCIQ%2Bsigned%2Fvalue%3D',
        );
        expect(buildFreewalletCallbackBody({ ...FIELDS, message: '' })).toBeNull();
        expect(buildFreewalletCallbackBody({
            ...FIELDS,
            message: 'x'.repeat(FREEWALLET_CALLBACK_BODY_MAX_BYTES),
        })).toBeNull();
    });
});

describe('FreeWallet sign-in confirmation token', () => {
    it('does not send until confirm and sends signed values to the parsed href once', async () => {
        const send = vi.fn().mockResolvedValue({ status: 503 });
        const pending = createPendingFreewalletCallback({ callback: CALLBACK, ...FIELDS, send });

        expect(pending).toMatchObject({ host: 'callback.example:8443', ...FIELDS });
        expect(Object.isFrozen(pending)).toBe(true);
        expect(send).not.toHaveBeenCalled();
        await expect(pending.confirm()).resolves.toEqual({ sent: true });
        expect(send).toHaveBeenCalledWith({ url: CALLBACK, ...FIELDS });
        await expect(pending.confirm()).resolves.toEqual({ sent: false, reason: 'NOT_CONFIRMED' });
        expect(send).toHaveBeenCalledTimes(1);
    });

    it('cancel and cancel then confirm send nothing', async () => {
        const send = vi.fn();
        const pending = createPendingFreewalletCallback({ callback: CALLBACK, ...FIELDS, send });
        expect(pending.cancel()).toEqual({ sent: false, reason: 'CANCELLED' });
        await expect(pending.confirm()).resolves.toEqual({ sent: false, reason: 'NOT_CONFIRMED' });
        expect(send).not.toHaveBeenCalled();
    });

    it('refuses missing and forged confirmation tokens', async () => {
        const send = vi.fn();
        await expect(sendFreewalletCallback({ url: CALLBACK, ...FIELDS }, undefined, send))
            .resolves.toEqual({ sent: false, reason: 'NOT_CONFIRMED' });
        await expect(sendFreewalletCallback({ url: CALLBACK, ...FIELDS }, {}, send))
            .resolves.toEqual({ sent: false, reason: 'NOT_CONFIRMED' });
        expect(send).not.toHaveBeenCalled();
    });

    it('always settles and ignores transport replies and failures', async () => {
        const rejected = createPendingFreewalletCallback({
            callback: CALLBACK,
            ...FIELDS,
            send: vi.fn().mockRejectedValue(new Error('offline')),
        });
        await expect(rejected.confirm()).resolves.toEqual({ sent: false, reason: 'SEND_FAILED' });

        const opaque = createPendingFreewalletCallback({
            callback: CALLBACK,
            ...FIELDS,
            send: vi.fn().mockResolvedValue(undefined),
        });
        await expect(opaque.confirm()).resolves.toEqual({ sent: true });

        const unconfirmedSend = vi.fn().mockResolvedValue({ sent: true, unconfirmed: true });
        const unconfirmed = createPendingFreewalletCallback({ callback: CALLBACK, ...FIELDS, send: unconfirmedSend });
        await expect(unconfirmed.confirm()).resolves.toEqual({ sent: true, unconfirmed: true });
        expect(unconfirmedSend).toHaveBeenCalledTimes(1);
    });

    it('does not mint pending state for a refused callback or body', () => {
        const send = vi.fn();
        for (const callback of [
            'http://example.com',
            'ftp://example.com',
            'javascript:alert(1)',
            'data:text/plain,done',
            'https://user:pass@example.com',
            'https://example.com/#done',
            'https://example.com/a b',
            'https://example.com/a\u0001b',
            'https://example.com/a\\b',
            'https:///done',
            `https://example.com/${'a'.repeat(2049)}`,
        ]) {
            expect(createPendingFreewalletCallback({ callback, ...FIELDS, send })).toBeNull();
        }
        expect(createPendingFreewalletCallback({ callback: CALLBACK, ...FIELDS, signature: '', send })).toBeNull();
        expect(send).not.toHaveBeenCalled();
    });
});
