// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createDefaultSettings } from '../../../../packages/core/src/schemas/settings.js';
import { MessagingProvider } from '../../../../packages/core/src/shared/MessagingProvider.jsx';
import { FeesNetworkPage } from '../../../../packages/core/src/shared/components/settings/FeesSection.jsx';
import { NotificationsSection } from '../../../../packages/core/src/shared/components/settings/NotificationsSection.jsx';
import { Settings, SETTINGS_SEARCH_ROWS } from '../../../../packages/core/src/shared/routes/Settings.jsx';

afterEach(() => cleanup());

function messaging(initial = createDefaultSettings()) {
    let stored = structuredClone(initial);
    return {
        getSettings: vi.fn(async () => structuredClone(stored)),
        updateSettings: vi.fn(async (patch) => {
            stored = { ...stored, ...patch };
            return structuredClone(stored);
        }),
        listConnectedSites: vi.fn(async () => []),
        listContacts: vi.fn(async () => []),
    };
}

function renderWithSettings(ui, initial = createDefaultSettings()) {
    return render(
        <MessagingProvider shell="web" messaging={messaging(initial)}>
            {ui}
        </MessagingProvider>,
    );
}

function renderSettings(initialSubpageId, props = {}, initial = createDefaultSettings()) {
    return renderWithSettings(
        <Settings
            activeWallet={{ id: 'wallet-1', name: 'Wallet' }}
            initialSubpageId={initialSubpageId}
            onBack={vi.fn()}
            {...props}
        />,
        initial,
    );
}

describe('PartyWallet settings visibility', () => {
    it('excludes hidden settings from the search catalog', () => {
        expect(SETTINGS_SEARCH_ROWS.privacy.map((item) => item.title)).not.toContain('Labels survive restore');
        expect(SETTINGS_SEARCH_ROWS.backup.map((item) => item.title)).not.toContain('Publish labels on-chain');
        expect(SETTINGS_SEARCH_ROWS.developer.map((item) => item.title)).not.toContain('Action queue');
        expect(SETTINGS_SEARCH_ROWS.notifications.map((item) => item.title)).not.toContain('Incoming messages');
    });

    it('hides Automatic Donations from Network and Fees', async () => {
        const { container } = renderSettings('g-network');

        await screen.findByRole('heading', { level: 1, name: 'Network and Fees' });
        expect(container.querySelector('[data-settings-row-id="ads"]')).toBeNull();
        expect(screen.queryByText('Automatic Donations')).toBeNull();
        expect(container.querySelector('[data-settings-row-id="fees"]')).not.toBeNull();
    });

    it('hides on-chain label backup while keeping local contact transfer', async () => {
        const { container } = renderSettings('g-backup');

        await screen.findByRole('heading', { level: 1, name: 'Backup and Recovery' });
        for (const id of ['privacy-labels', 'backup-publish', 'backup-restore']) {
            expect(container.querySelector(`[data-settings-row-id="${id}"]`)).toBeNull();
        }
        expect(container.querySelector('[data-settings-row-id="backup-contacts-export"]')).not.toBeNull();
        expect(container.querySelector('[data-settings-row-id="backup-contacts-import"]')).not.toBeNull();
    });

    it('hides the action queue, test networks and regtest faucet rows', async () => {
        const initial = createDefaultSettings();
        initial.developerMode = true;
        const { container } = renderSettings('g-advanced', {
            onNavigateToAdvanced: vi.fn(),
            onNavigateToActionQueue: vi.fn(),
        }, initial);

        await screen.findByRole('switch', { name: 'Developer mode' });
        expect(container.querySelector('[data-settings-row-id="advanced-action"]')).not.toBeNull();
        expect(container.querySelector('[data-settings-row-id="advanced-queue"]')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: /^Developer options/ }));
        await screen.findByRole('heading', { level: 1, name: 'Developer Options' });
        expect(container.querySelector('[data-settings-row-id="developer-test-networks"]')).toBeNull();
        expect(container.querySelector('[data-settings-row-id="developer-faucet"]')).toBeNull();
        expect(container.querySelector('[data-settings-row-id="developer-logs"]')).not.toBeNull();
    });

    it('hides watcher-backed events from the grouped Notifications page', async () => {
        const { container } = renderSettings('g-notifications');

        await screen.findByRole('heading', { level: 1, name: 'Notifications' });
        for (const key of ['messages', 'governancePolls', 'deadlines', 'dispenserEscrow']) {
            expect(container.querySelector(`[data-settings-row-id="notifications-${key}"]`)).toBeNull();
        }
        for (const key of ['txConfirmations', 'incomingReceipts', 'dispenserFills', 'orderFills']) {
            expect(container.querySelector(`[data-settings-row-id="notifications-${key}"]`)).not.toBeNull();
        }
    });

    it('hides watcher-backed switches from the standalone Notifications section', async () => {
        renderWithSettings(<NotificationsSection />);

        await screen.findByRole('switch', { name: 'Transaction confirmations' });
        for (const name of ['Incoming messages', 'Governance polls', 'Deadlines', 'Dispenser running low']) {
            expect(screen.queryByRole('switch', { name })).toBeNull();
        }
        expect(screen.getByRole('switch', { name: 'Dispenser fills' })).toBeTruthy();
        expect(screen.getByRole('switch', { name: 'Order fills' })).toBeTruthy();
    });

    it('keeps fee bump on Counterparty and hides it on Dogeparty', async () => {
        const initial = createDefaultSettings();
        initial.fees = {
            'bitcoin-mainnet': { strategy: 'normal', rbfByDefault: false, customSatsPerKb: null },
            'dogecoin-mainnet': { strategy: 'normal', rbfByDefault: false, customSatsPerKb: null },
        };

        const view = renderWithSettings(<FeesNetworkPage chainId="bitcoin-mainnet" />, initial);
        expect(await screen.findByTestId('fee-bump-switch')).toBeTruthy();

        view.unmount();
        renderWithSettings(<FeesNetworkPage chainId="dogecoin-mainnet" />, initial);
        await waitFor(() => expect(screen.getByLabelText('Dogecoin fee strategy')).toBeTruthy());
        expect(screen.queryByTestId('fee-bump-switch')).toBeNull();
    });
});
