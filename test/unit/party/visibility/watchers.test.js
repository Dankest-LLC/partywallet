// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
    PARTY_DISABLED_WATCHERS,
    partyWatcherMayStart,
} from '../../../../packages/party/src/visibility/index.js';

describe('PartyWallet watcher visibility', () => {
    it('does not invoke any disabled watcher start callback', () => {
        const starts = Object.fromEntries(PARTY_DISABLED_WATCHERS.map((name) => [name, vi.fn()]));

        for (const [name, start] of Object.entries(starts)) {
            if (partyWatcherMayStart(name)) start();
        }

        expect(Object.keys(starts)).toEqual([
            'DispenserEscrowWatcher',
            'GovernancePollWatcher',
            'DeadlineWatcher',
        ]);
        for (const start of Object.values(starts)) expect(start).not.toHaveBeenCalled();
    });

    it('allows compatible watchers only when no instance is running', () => {
        expect(partyWatcherMayStart('PriceAlertWatcher')).toBe(true);
        expect(partyWatcherMayStart('PriceAlertWatcher', {})).toBe(false);
    });

    it('gates all three web startup sites through the fork predicate', () => {
        const source = readFileSync('packages/web/src/hostBridge.js', 'utf8');

        for (const name of PARTY_DISABLED_WATCHERS) {
            expect(source).toContain(`if (partyWatcherMayStart('${name}', `);
        }
    });
});
