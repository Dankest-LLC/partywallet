// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import React, { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { MessagingProvider } from '../../../packages/core/src/shared/MessagingProvider.jsx';
import { recordLastUsedChain } from '../../../packages/core/src/shared/chainSelection.js';
import {
    SETTINGS_CHANGED_EVENT,
    useSettings,
} from '../../../packages/core/src/shared/hooks/useSettings.js';

function LastUsedChainView({ onMount }) {
    const { settings } = useSettings();
    useEffect(() => {
        onMount();
    }, [onMount]);
    return <span>{settings?.lastUsedChain?.mainnet || 'none'}</span>;
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('recordLastUsedChain settings propagation', () => {
    it('dispatches the shared settings event with the updated record', async () => {
        const updated = {
            activeNetwork: 'mainnet',
            lastUsedChain: { mainnet: 'dogecoin-mainnet' },
        };
        const dispatchEvent = vi.spyOn(window, 'dispatchEvent');

        await recordLastUsedChain({
            updateSettings: vi.fn().mockResolvedValue(updated),
        }, 'dogecoin-mainnet');

        const event = dispatchEvent.mock.calls
            .map(([candidate]) => candidate)
            .find((candidate) => candidate.type === SETTINGS_CHANGED_EVENT);
        expect(event).toMatchObject({
            type: 'xc:settings-changed',
            detail: updated,
        });
    });

    it('updates a mounted useSettings consumer without a remount', async () => {
        let settings = {
            activeNetwork: 'mainnet',
            lastUsedChain: { mainnet: 'bitcoin-mainnet' },
        };
        const messaging = {
            getSettings: vi.fn(async () => settings),
            updateSettings: vi.fn(async (patch) => {
                settings = {
                    ...settings,
                    lastUsedChain: {
                        ...settings.lastUsedChain,
                        ...patch.lastUsedChain,
                    },
                };
                return settings;
            }),
        };
        const onMount = vi.fn();

        render(
            <MessagingProvider shell="web" messaging={messaging}>
                <LastUsedChainView onMount={onMount} />
            </MessagingProvider>,
        );
        await screen.findByText('bitcoin-mainnet');

        await act(async () => {
            await recordLastUsedChain(messaging, 'dogecoin-mainnet');
        });

        expect(screen.getByText('dogecoin-mainnet')).toBeInTheDocument();
        expect(onMount).toHaveBeenCalledTimes(1);
    });
});
