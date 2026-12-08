// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleSiteRequestCommand } from '../../../packages/desktop/main/siteRequest.js';

const { sendMessage } = vi.hoisted(() => ({ sendMessage: vi.fn() }));
vi.mock('../../../packages/desktop/renderer/bridgeMessaging.js', () => ({ sendMessage }));
vi.mock('../../../packages/desktop/renderer/errorCapture.js', () => ({ getRecentShellErrors: vi.fn(() => []) }));
const messaging = await import('../../../packages/desktop/renderer/messaging.js');

const FIELDS = Object.freeze({
    address: 'address value',
    message: 'message & value',
    signature: 'signature/value',
});
const COMMAND = Object.freeze({
    type: 'signin-callback',
    url: 'https://example.com/callback',
    fields: FIELDS,
});

beforeEach(() => sendMessage.mockReset());
afterEach(() => vi.unstubAllGlobals());

describe('desktop FreeWallet sign-in callback', () => {
    it('renderer sends the dedicated preload message straight to the bridge', async () => {
        expect(messaging.sendFreewalletCallback).toBeTypeOf('function');
        const bridgeSend = vi.fn(async () => ({ sent: true, status: 204 }));
        vi.stubGlobal('xchainWalletBridge', { sendMessage: bridgeSend });
        await expect(messaging.sendFreewalletCallback({ url: COMMAND.url, ...FIELDS }))
            .resolves.toEqual({ sent: true });
        expect(bridgeSend).toHaveBeenCalledWith({
            type: 'siteRequest.signinCallback',
            request: { url: COMMAND.url, ...FIELDS },
        });
        expect(sendMessage).not.toHaveBeenCalled();
    });

    it('renderer reads main replies without an envelope: delivered non-2xx is sent, 3xx unconfirmed, refusals not sent', async () => {
        for (const [reply, outcome] of [
            [{ sent: false, reason: 'HTTP_STATUS', status: 400 }, { sent: true }],
            [{ sent: false, reason: 'HTTP_STATUS', status: 302 }, { sent: true, unconfirmed: true }],
            [{ sent: false, reason: 'REFUSED_ADDRESS' }, { sent: false, reason: 'REFUSED_ADDRESS' }],
            [{ sent: false, reason: 'NETWORK' }, { sent: false, reason: 'NETWORK' }],
        ]) {
            vi.stubGlobal('xchainWalletBridge', { sendMessage: vi.fn(async () => reply) });
            await expect(messaging.sendFreewalletCallback({ url: COMMAND.url, ...FIELDS }))
                .resolves.toEqual(outcome);
        }
    });

    it('main posts a pinned form callback with developer-mode exceptions disabled', async () => {
        const dispatcher = { close: vi.fn(async () => {}) };
        const dispatcherFactory = vi.fn(() => dispatcher);
        const fetchImpl = vi.fn(async () => ({ status: 204 }));
        const resolve = vi.fn().mockResolvedValue(['8.8.8.8']);
        await expect(handleSiteRequestCommand(COMMAND, {
            developerMode: true,
            resolve,
            fetchImpl,
            dispatcherFactory,
        })).resolves.toEqual({ sent: true, status: 204 });
        expect(fetchImpl).toHaveBeenCalledWith(COMMAND.url, expect.objectContaining({
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            body: 'address=address+value&message=message+%26+value&signature=signature%2Fvalue',
            redirect: 'manual',
            credentials: 'omit',
            dispatcher,
        }));

        await expect(handleSiteRequestCommand({
            ...COMMAND,
            url: 'http://localhost:8080/callback',
        }, { developerMode: true, resolve, fetchImpl, dispatcherFactory }))
            .resolves.toEqual({ sent: false, reason: 'BAD_REQUEST' });
    });

    it('main never follows a 307 or 308 redirect to another host', async () => {
        for (const status of [307, 308]) {
            const fetchImpl = vi.fn(async () => ({ status, headers: { location: 'https://other.example/steal' } }));
            await expect(handleSiteRequestCommand(COMMAND, {
                resolve: vi.fn().mockResolvedValue(['8.8.8.8']),
                fetchImpl,
                dispatcherFactory: () => ({ close: async () => {} }),
            })).resolves.toEqual({ sent: false, reason: 'HTTP_STATUS', status });
            expect(fetchImpl).toHaveBeenCalledTimes(1);
            expect(fetchImpl.mock.calls[0][0]).toBe(COMMAND.url);
            expect(fetchImpl.mock.calls[0][1].redirect).toBe('manual');
        }
    });

    it('refuses extra keys, bad URLs, and private DNS answers before fetch', async () => {
        const fetchImpl = vi.fn();
        await expect(handleSiteRequestCommand({ ...COMMAND, extra: true }, { fetchImpl }))
            .resolves.toEqual({ sent: false, reason: 'BAD_REQUEST' });
        await expect(handleSiteRequestCommand({ ...COMMAND, url: 'https://user@example.com/cb' }, { fetchImpl }))
            .resolves.toEqual({ sent: false, reason: 'BAD_REQUEST' });
        await expect(handleSiteRequestCommand(COMMAND, {
            resolve: vi.fn().mockResolvedValue(['10.0.0.1']),
            fetchImpl,
        })).resolves.toEqual({ sent: false, reason: 'REFUSED_ADDRESS' });
        expect(fetchImpl).not.toHaveBeenCalled();
    });
});
