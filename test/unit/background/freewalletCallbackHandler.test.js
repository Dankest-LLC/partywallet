// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it, vi } from 'vitest';
import * as backgroundHost from '../../../packages/extension/src/background/createBackgroundHost.js';
import { attachChromeRuntime } from '../../../packages/extension/src/background/ChromeRuntimeAdapter.js';

const { sendMessage } = vi.hoisted(() => ({ sendMessage: vi.fn() }));
vi.mock('../../../packages/extension/src/shared/chromeMessaging.js', () => ({
    RUNTIME_MESSAGE_TIMEOUT_MS: 30000,
    sendMessage,
}));
const popupMessaging = await import('../../../packages/extension/src/popup/messaging.js');

const EXT_ID = 'abcdefghijklmnopabcdefghijklmnop';
const FIELDS = Object.freeze({
    url: 'https://example.com/callback',
    address: 'address value',
    message: 'message & value',
    signature: 'signature/value',
});

describe('extension FreeWallet callback handler', () => {
    it('is exposed by popup messaging and registered as a privileged route', async () => {
        expect(popupMessaging.sendFreewalletCallback).toBeTypeOf('function');
        expect(backgroundHost.handleFreewalletCallback).toBeTypeOf('function');
        popupMessaging.sendFreewalletCallback(FIELDS);
        expect(sendMessage).toHaveBeenCalledWith('party.freewalletCallback', FIELDS);
    });

    it('records a TypeError reply as unconfirmed with one attempt', async () => {
        const fetchImpl = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
        await expect(backgroundHost.handleFreewalletCallback(FIELDS, { fetchImpl }))
            .resolves.toEqual({ sent: true, unconfirmed: true });
        expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it('posts the exact form without credentials and refuses malformed requests', async () => {
        const fetchImpl = vi.fn().mockResolvedValue({ status: 204 });
        await expect(backgroundHost.handleFreewalletCallback(FIELDS, { fetchImpl }))
            .resolves.toEqual({ sent: true });
        expect(fetchImpl).toHaveBeenCalledWith(FIELDS.url, {
            method: 'POST',
            mode: 'cors',
            credentials: 'omit',
            redirect: 'error',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            body: 'address=address+value&message=message+%26+value&signature=signature%2Fvalue',
        });
        for (const request of [
            { ...FIELDS, extra: true },
            { ...FIELDS, url: 'http://example.com/callback' },
            { ...FIELDS, signature: '' },
        ]) {
            await expect(backgroundHost.handleFreewalletCallback(request, { fetchImpl }))
                .resolves.toEqual({ sent: false, reason: 'BAD_REQUEST' });
        }
        expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it('never lets a site-origin sender reach the privileged callback route', async () => {
        let listener;
        const runtime = {
            id: EXT_ID,
            onMessage: {
                addListener(next) { listener = next; },
                removeListener() {},
            },
        };
        const host = { handle: vi.fn(async () => ({ ok: true })) };
        attachChromeRuntime(host, runtime);
        const reply = await new Promise((resolve) => listener(
            { type: 'party.freewalletCallback', request: FIELDS },
            { id: EXT_ID, origin: 'https://site.example', url: 'https://site.example/', tab: { id: 1 } },
            resolve,
        ));
        expect(reply.error.code).toBe('FORBIDDEN_SENDER');
        expect(host.handle).not.toHaveBeenCalled();
    });
});
