// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, describe, expect, it, vi } from 'vitest';
import * as messaging from '../../../packages/web/src/messaging.js';

const FIELDS = Object.freeze({
    url: 'https://example.com/callback',
    address: 'address value',
    message: 'message & value',
    signature: 'signature/value',
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('web FreeWallet callback sender', () => {
    it('posts a CORS-simple ordered form that refuses redirects and omits credentials', async () => {
        expect(messaging.sendFreewalletCallback).toBeTypeOf('function');
        const fetchImpl = vi.fn().mockResolvedValue({ status: 204 });
        vi.stubGlobal('fetch', fetchImpl);

        await expect(messaging.sendFreewalletCallback(FIELDS)).resolves.toEqual({ sent: true });

        expect(fetchImpl).toHaveBeenCalledTimes(1);
        expect(fetchImpl).toHaveBeenCalledWith('https://example.com/callback', {
            method: 'POST',
            mode: 'cors',
            credentials: 'omit',
            redirect: 'error',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            body: 'address=address+value&message=message+%26+value&signature=signature%2Fvalue',
        });
    });

    it('records an unreadable reply or refused redirect as unconfirmed and never retries', async () => {
        const fetchImpl = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
        vi.stubGlobal('fetch', fetchImpl);

        await expect(messaging.sendFreewalletCallback(FIELDS))
            .resolves.toEqual({ sent: true, unconfirmed: true });
        expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it('reports a non-TypeError failure as not sent, without a retry', async () => {
        const fetchImpl = vi.fn().mockRejectedValue(new DOMException('aborted', 'AbortError'));
        vi.stubGlobal('fetch', fetchImpl);

        await expect(messaging.sendFreewalletCallback(FIELDS))
            .resolves.toEqual({ sent: false, reason: 'SEND_FAILED' });
        expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it('refuses a bad target without calling fetch', async () => {
        const fetchImpl = vi.fn();
        vi.stubGlobal('fetch', fetchImpl);

        await expect(messaging.sendFreewalletCallback({ ...FIELDS, url: 'http://example.com/callback' }))
            .resolves.toEqual({ sent: false, reason: 'BAD_REQUEST' });
        expect(fetchImpl).not.toHaveBeenCalled();
    });
});
