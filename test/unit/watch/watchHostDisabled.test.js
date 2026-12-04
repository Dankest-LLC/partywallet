// @vitest-environment node
// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { afterEach, describe, expect, it, vi } from 'vitest';
import { watchControls } from '../../../packages/core/src/shared/components/settings/watchSectionControls.js';
import {
    publishHomeState,
    startWatchHost,
    stopWatchHost,
} from '../../../packages/core/src/watch/watchHost.js';

const nativeTarget = () => ({
    Capacitor: { isNativePlatform: () => true },
});

const bridge = () => ({
    isAvailable: vi.fn(async () => true),
    sendSnapshot: vi.fn(async () => true),
    sendImage: vi.fn(),
    sendDetail: vi.fn(),
    removeWatchData: vi.fn(),
});

const enabledState = () => ({
    rows: [{
        chainId: 'bitcoin-mainnet',
        tick: 'BTC',
        kind: 'native',
        displayName: 'Bitcoin',
        quantity: '1',
        pendingQuantity: '0',
        divisibility: 0,
        fiatRate: 20_000,
    }],
    activeByChain: {},
    inbox: [],
    settings: {
        activeNetwork: 'mainnet',
        watch: { enabled: true, showTotal: true, startIn: 'fiat' },
    },
});

describe('watch host disabled publishing', () => {
    afterEach(() => stopWatchHost());

    it('publishes an empty disabled snapshot when Settings toggles off without Home mounted', async () => {
        const watchBridge = bridge();
        await startWatchHost({
            target: nativeTarget(),
            bridge: watchBridge,
            now: () => 1_700_000_000_000,
        });
        publishHomeState(enabledState());
        expect(watchBridge.sendSnapshot).toHaveBeenCalledOnce();
        expect(watchBridge.sendSnapshot.mock.calls[0][0].rows).toHaveLength(1);

        const update = vi.fn(async (patch) => ({ ...enabledState().settings, ...patch }));
        await watchControls.enabled.write(false, update);

        expect(update).toHaveBeenCalledWith({ watch: { enabled: false } });
        expect(watchBridge.sendSnapshot).toHaveBeenCalledTimes(2);
        expect(watchBridge.sendSnapshot.mock.calls[1][0]).toMatchObject({
            rows: [],
            hidden: false,
            walletName: '',
            totals: { fiatText: '', unitsText: 'Balances' },
            settings: { enabled: false },
        });
        expect(watchBridge.removeWatchData).not.toHaveBeenCalled();
    });

    it('does not publish the disabled state when saving the toggle fails', async () => {
        const watchBridge = bridge();
        await startWatchHost({ target: nativeTarget(), bridge: watchBridge });
        publishHomeState(enabledState());

        const failure = new Error('save failed');
        await expect(watchControls.enabled.write(false, async () => { throw failure; }))
            .rejects.toBe(failure);

        expect(watchBridge.sendSnapshot).toHaveBeenCalledOnce();
        expect(watchBridge.sendSnapshot.mock.calls[0][0].settings.enabled).toBe(true);
    });
});
