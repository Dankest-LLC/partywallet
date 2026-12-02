// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it, vi } from 'vitest';
import {
    BOOT_CSP_SETTINGS_KEY,
    ENDPOINT_SAVE_PENDING_KEY,
    finishEndpointSaveCheck,
    saveBootCspSettings,
    stageEndpointSaveCheck,
    takeEndpointSaveNotice,
} from '../../../packages/web/src/bootCsp.js';

function fakeStorage(initial = {}) {
    const values = new Map(Object.entries(initial));
    return {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, String(value)),
        removeItem: (key) => values.delete(key),
    };
}

const chain = { id: 'bitcoin-mainnet', coin: 'BTC' };
const previous = {
    explorerUrl: 'https://explorer.xchain.io',
    encoderUrl: 'https://encoder.xchain.io',
    hubUrl: 'https://hub.xchain.io',
    custom: false,
};

function candidate(origin) {
    return {
        ...previous,
        explorerUrl: `${origin}/explorer`,
        custom: true,
    };
}

describe('web endpoint save under the boot CSP', () => {
    it('saves a new origin without a pre-save probe and checks it after reload', async () => {
        const storage = fakeStorage({
            [BOOT_CSP_SETTINGS_KEY]: JSON.stringify({ sdkEndpoints: {} }),
        });
        const noticeStorage = fakeStorage();
        const reload = vi.fn();
        const check = vi.fn().mockResolvedValue({ ok: true, failures: [] });
        const next = candidate('https://new-node.example');

        const deferred = stageEndpointSaveCheck({
            chainId: chain.id,
            previous,
            changed: { explorerUrl: next.explorerUrl, chain },
        }, { storage, noticeStorage, pageOrigin: 'https://wallet.example' });
        if (!deferred) await check({ explorerUrl: next.explorerUrl, chain });
        saveBootCspSettings({ sdkEndpoints: { [chain.id]: next } }, storage);
        reload();

        expect(deferred).toBe(true);
        expect(check).not.toHaveBeenCalled();
        expect(reload).toHaveBeenCalledOnce();

        await finishEndpointSaveCheck({
            settings: { sdkEndpoints: { [chain.id]: next } },
            chain,
            storage,
            noticeStorage,
            check,
            update: vi.fn(),
        });

        expect(check).toHaveBeenCalledOnce();
        expect(check.mock.calls[0][0]).toMatchObject({
            explorerUrl: next.explorerUrl,
            encoderUrl: undefined,
            hubUrl: undefined,
            chain,
        });
        expect(storage.getItem(ENDPOINT_SAVE_PENDING_KEY)).toBeNull();
    });

    it('restores the previous endpoints and exposes the failed-server notice', async () => {
        const storage = fakeStorage({
            [BOOT_CSP_SETTINGS_KEY]: JSON.stringify({ sdkEndpoints: {} }),
        });
        const noticeStorage = fakeStorage();
        const reload = vi.fn();
        const next = candidate('https://bad-node.example');
        const update = vi.fn(async (patch) => {
            saveBootCspSettings({ sdkEndpoints: patch.sdkEndpoints }, storage);
            reload();
        });
        stageEndpointSaveCheck({
            chainId: chain.id,
            previous,
            changed: { explorerUrl: next.explorerUrl, chain },
        }, { storage, noticeStorage, pageOrigin: 'https://wallet.example' });

        const result = await finishEndpointSaveCheck({
            settings: { sdkEndpoints: { [chain.id]: next } },
            chain,
            storage,
            noticeStorage,
            check: vi.fn().mockResolvedValue({
                ok: false,
                failures: [{ which: 'explorer', reason: 'unreachable' }],
            }),
            update,
        });

        expect(result.status).toBe('restored');
        expect(update).toHaveBeenCalledWith({
            sdkEndpoints: { [chain.id]: previous },
        });
        expect(reload).toHaveBeenCalledOnce();
        expect(storage.getItem(ENDPOINT_SAVE_PENDING_KEY)).toBeNull();
        expect(takeEndpointSaveNotice(chain.id, noticeStorage)).toEqual([
            { which: 'explorer', reason: 'unreachable' },
        ]);
        expect(takeEndpointSaveNotice(chain.id, noticeStorage)).toBeNull();
    });

    it('checks before saving when the changed origin is already projected', async () => {
        const existing = candidate('https://saved-node.example');
        const storage = fakeStorage({
            [BOOT_CSP_SETTINGS_KEY]: JSON.stringify({
                sdkEndpoints: { [chain.id]: existing },
            }),
        });
        const noticeStorage = fakeStorage();
        const check = vi.fn().mockResolvedValue({ ok: true, failures: [] });
        const changedUrl = 'https://saved-node.example/another-path';

        const deferred = stageEndpointSaveCheck({
            chainId: chain.id,
            previous: existing,
            changed: { explorerUrl: changedUrl, chain },
        }, { storage, noticeStorage, pageOrigin: 'https://wallet.example' });
        if (!deferred) await check({ explorerUrl: changedUrl, chain });

        expect(deferred).toBe(false);
        expect(check).toHaveBeenCalledOnce();
        expect(storage.getItem(ENDPOINT_SAVE_PENDING_KEY)).toBeNull();
    });
});
