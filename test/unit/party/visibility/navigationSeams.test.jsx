// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { useNavHistory } from '../../../../packages/core/src/ui/navHistory.js';
import { visibleWalletMenu } from '../../../../packages/core/src/shared/walletMenu.js';
import { BottomTabBar } from '../../../../packages/core/src/shared/components/BottomTabBar.jsx';
import { ActionsMenu } from '../../../../packages/core/src/shared/routes/ActionsMenu.jsx';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { buildCommands } from '../../../../packages/core/src/shared/commandPalette/commandRegistry.js';
import { isPartyViewVisible } from '../../../../packages/party/src/visibility/index.js';

afterEach(cleanup);

describe('PartyWallet navigation seams', () => {
    it('redirects every hidden navigation operation to Home', () => {
        const { result } = renderHook(() => useNavHistory({ initialView: 'sign-psbt' }));
        expect(result.current.view).toBe('home');

        act(() => result.current.navigate('receive'));
        expect(result.current.view).toBe('receive');
        act(() => result.current.navigate('mint'));
        expect(result.current.view).toBe('home');

        act(() => result.current.navigateRoot('settings'));
        expect(result.current.view).toBe('settings');
        act(() => result.current.replace('broadcast'));
        expect(result.current.view).toBe('home');

        act(() => result.current.reset('receive'));
        expect(result.current.view).toBe('receive');
        act(() => result.current.land('unknown-upstream-view'));
        expect(result.current.view).toBe('home');

        act(() => result.current.reset('receive'));
        act(() => result.current.sync('contract-execute'));
        expect(result.current.view).toBe('home');
    });

    it('filters the wallet menu and compact tab bar', () => {
        const menuIds = visibleWalletMenu({
            hasDexSurface: true,
            hasVmAddress: true,
            hasBtcAddress: true,
            hasGovernanceAddress: true,
        }).flatMap((group) => group.rows.map((row) => row.id));
        expect(menuIds).toEqual([
            'home', 'send', 'receive', 'history', 'addresses', 'settings', 'alerts',
            'wallet-picker', 'account-picker', 'add-wallet', 'add-account',
        ]);

        const { container } = render(
            <BottomTabBar currentView="home" onSelect={() => {}} onOpenSettings={() => {}} />,
        );
        expect(Array.from(container.querySelectorAll('[data-bottom-tab]'), (node) => node.dataset.bottomTab))
            .toEqual(['home', 'send', 'receive', 'history', 'settings']);
    });

    it('keeps Send and Receive in All Actions while removing hidden entries', () => {
        render(
            <MessagingProvider shell="web" messaging={{}}>
                <ActionsMenu
                    entries={[
                        { id: 'receive', label: 'Receive', onSelect: vi.fn() },
                        { id: 'send', label: 'Send', onSelect: vi.fn() },
                        { id: 'mint', label: 'Mint', onSelect: vi.fn() },
                    ]}
                    onBack={() => {}}
                />
            </MessagingProvider>,
        );
        expect(screen.getByRole('button', { name: /Receive/ })).toBeTruthy();
        expect(screen.getByRole('button', { name: /Send/ })).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Mint/ })).toBeNull();
    });

    it('emits palette navigation commands only for visible views', () => {
        const navigate = vi.fn();
        const commands = buildCommands({
            navigate,
            hasDexSurface: true,
            hasVmAddress: true,
            hasBtcAddress: true,
            hasGovernanceAddress: true,
        });
        for (const command of commands) command.run();
        expect(navigate.mock.calls.length).toBeGreaterThan(0);
        for (const [view] of navigate.mock.calls) expect(isPartyViewVisible(view), view).toBe(true);
        expect(commands.some((command) => command.id === 'nav-send')).toBe(true);
        expect(commands.some((command) => command.id === 'create-mint')).toBe(false);
    });
});
