// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { TokenDetail } from '../../../../packages/core/src/shared/routes/TokenDetail.jsx';
import { __clearTokenInfoCache } from '../../../../packages/core/src/shared/hooks/useTokenInfo.js';
import { isPartyViewVisible } from '../../../../packages/party/src/visibility/index.js';
import {
    filterPartyTokenOwnerActions,
    tokenDetailActionTargetView,
} from '../../../../packages/party/src/visibility/tokenDetail.js';

const ASSETS = [
    { chainId: 'bitcoin-mainnet', tick: 'XCP' },
    { chainId: 'dogecoin-mainnet', tick: 'XDP' },
];

const MANAGE_ACTION_NAMES = [
    'onIssueSubtoken', 'onMint', 'onDestroy', 'onLock', 'onMintSettings',
    'onCallbackSettings', 'onExecuteCallback', 'onAccessLists',
    'onUseSharedBlockList', 'onBridgeSettings', 'onPauseToken',
    'onUpdateDescription', 'onAttachContent', 'onGatedContent',
    'onManageRoster', 'onTransferOwnership', 'onSellOwnership',
    'onCreateDispenser', 'onPayDividend', 'onAirdrop', 'onBroadcast',
    'onBindController', 'onUnbindController',
];

const HIDDEN_OWNER_SECTIONS = [
    'Rules and automation',
];

const OWNER_ACTION_TARGETS = {
    destroy: 'destroy',
    'issue-subtoken': 'wizard',
    'lock-settings': 'lock',
    mint: 'mint',
    'mint-settings': 'mint-settings',
    airdrop: 'airdrop',
    broadcast: 'broadcast',
    dispenser: 'dispenser',
    dividend: 'dividend',
    oracle: 'oracle',
    artwork: 'attach-content',
    description: 'description',
    'gated-content': 'gated-publish',
    'official-list': 'project-roster',
    controller: 'controller-bind',
    'controller-unbind': 'controller-unbind',
    'sell-name': 'sell-name',
    transfer: 'transfer',
    'access-lists': 'access-lists',
    bridge: 'bridge-settings',
    'callback-settings': 'callback-settings',
    'execute-callback': 'execute-callback',
    'pause-token': 'pause-token',
    'shared-block-list': 'access-lists',
};

let savedResizeObserver;
beforeAll(() => {
    class StubObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() { return []; }
    }
    savedResizeObserver = globalThis.ResizeObserver;
    globalThis.ResizeObserver = globalThis.ResizeObserver || StubObserver;
});

afterAll(() => { globalThis.ResizeObserver = savedResizeObserver; });
afterEach(() => {
    cleanup();
    __clearTokenInfoCache();
});

describe('PartyWallet token detail controls', () => {
    it('maps every issuer action to its shell destination', () => {
        const actions = Object.keys(OWNER_ACTION_TARGETS).map((id) => ({ id }));
        expect(Object.fromEntries(actions.map(({ id }) => [id, tokenDetailActionTargetView(id)])))
            .toEqual(OWNER_ACTION_TARGETS);
        expect(filterPartyTokenOwnerActions(actions).map(({ id }) => id))
            .toEqual(actions.filter(({ id }) => isPartyViewVisible(OWNER_ACTION_TARGETS[id])).map(({ id }) => id));
    });

    it.each(ASSETS)('renders only allowed actions and tabs for $tick', async ({ chainId, tick }) => {
        let settings = {
            activeNetwork: 'mainnet',
            walletMode: 'full',
            watchedTokens: [],
            pinnedTokens: [],
            hiddenTokens: [],
        };
        const messaging = {
            getSettings: vi.fn().mockImplementation(() => Promise.resolve(settings)),
            updateSettings: vi.fn().mockImplementation((patch) => {
                settings = { ...settings, ...patch };
                return Promise.resolve(settings);
            }),
            getTokenInfo: vi.fn().mockResolvedValue({ creator: 'token-creator', divisibility: 8 }),
            getAddressesByChain: vi.fn().mockResolvedValue({ [chainId]: [] }),
            getHoldersForToken: vi.fn().mockResolvedValue({ data: [] }),
            getSupplyHistory: vi.fn().mockResolvedValue([]),
            listGatedContent: vi.fn().mockResolvedValue([]),
        };
        const manageActions = Object.fromEntries(MANAGE_ACTION_NAMES.map((name) => [name, vi.fn()]));
        render(
            <MessagingProvider shell="web" messaging={messaging}>
                <TokenDetail
                    walletId="wallet"
                    chainId={chainId}
                    tick={tick}
                    kind="token"
                    quantity="100000000"
                    onBack={() => {}}
                    onSend={vi.fn()}
                    onReceive={vi.fn()}
                    onBuy={vi.fn()}
                    onViewActivity={vi.fn()}
                    manageActions={manageActions}
                />
            </MessagingProvider>,
        );

        const actions = within(await screen.findByRole('list', { name: `Actions for ${tick}` }));
        await waitFor(() => expect(actions.getByRole('button', { name: /^Hide\b/ })).toBeTruthy());
        const actionButtons = actions.getAllByRole('button');
        const expectedActionIds = ['send', 'receive', 'exchange', 'pin', 'hide']
            .filter((id) => {
                const targetView = tokenDetailActionTargetView(id);
                return targetView === null || isPartyViewVisible(targetView);
            });
        expect(actionButtons.map((button) => button.dataset.actionId)).toEqual(expectedActionIds);
        for (const button of actionButtons) {
            const targetView = tokenDetailActionTargetView(button.dataset.actionId);
            expect(targetView === null || isPartyViewVisible(targetView), `${button.dataset.actionId} -> ${targetView}`).toBe(true);
        }

        expect(Boolean(screen.queryByRole('button', { name: /^Send\b/ }))).toBe(isPartyViewVisible('send'));
        expect(actions.getByRole('button', { name: /^Exchange\b/ })).toBeTruthy();
        expect(screen.getByRole('tab', { name: /History/ })).toBeTruthy();
        expect(screen.getByRole('tab', { name: /Files/ })).toBeTruthy();
        expect(screen.queryByText('No balance to send.')).toBeNull();
        const supply = within(screen.getByRole('region', { name: 'Supply' }));
        expect(supply.getAllByRole('button').map((button) => button.dataset.actionId))
            .toEqual(['destroy', 'issue-subtoken', 'lock-settings', 'mint']);
        const distribute = within(screen.getByRole('region', { name: 'Distribute' }));
        expect(distribute.getAllByRole('button').map((button) => button.dataset.actionId))
            .toEqual(['broadcast', 'dispenser', 'dividend']);
        const page = within(screen.getByRole('region', { name: 'Token page' }));
        expect(page.getAllByRole('button').map((button) => button.dataset.actionId))
            .toEqual(['description']);
        const ownership = within(screen.getByRole('region', { name: 'Ownership' }));
        expect(ownership.getAllByRole('button').map((button) => button.dataset.actionId))
            .toEqual(['transfer']);
        for (const section of HIDDEN_OWNER_SECTIONS) {
            expect(screen.queryByRole('region', { name: section })).toBeNull();
        }
    });
});
