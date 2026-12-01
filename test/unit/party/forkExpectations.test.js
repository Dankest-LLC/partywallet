// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import { PARTY_FORK_EXPECTATIONS } from '../../vitest/party-fork-expectations.js';

describe('PartyWallet upstream expectation catalog', () => {
    it('keeps every pin named, reasoned, unique, and counted', () => {
        const keys = PARTY_FORK_EXPECTATIONS.map(({ file, test }) => `${file}\0${test}`);
        const counts = Object.fromEntries(Object.entries(Object.groupBy(
            PARTY_FORK_EXPECTATIONS,
            ({ reason }) => reason,
        )).map(([reason, entries]) => [reason, entries.length]));

        expect(new Set(keys).size).toBe(keys.length);
        expect(PARTY_FORK_EXPECTATIONS).toHaveLength(398);
        expect(counts).toEqual({
            'PartyWallet intentionally replaces upstream product identity and association metadata.': 43,
            'PartyWallet intentionally hides this XChain-only navigation surface.': 203,
            'PartyWallet intentionally omits Litecoin from visible chain choices.': 43,
            'PartyWallet intentionally replaces XChain service origins with protocol adapter origins.': 8,
            'PartyWallet intentionally disables implicit remote registry sync.': 10,
            'PartyWallet adds a fork-only live-balance E2E flow with an explicit startup opt-out.': 1,
            'PartyWallet intentionally takes updates only from PartyWallet hosts.': 14,
            'PartyWallet injects its own window.partywallet provider and message channel so XChain Wallet is never mistaken for it.': 59,
            'PartyWallet replaces the explorer, encoder and hub fields with one Counterparty or Dogeparty server field.': 16,
            'PartyWallet numbers its own releases from 0.2.0, which matches unrelated version literals in upstream fixtures.': 1,
        });
    });

    it('marks only all-pin files for config-level exclusion', () => {
        const files = [...new Set(PARTY_FORK_EXPECTATIONS
            .filter(({ wholeFile }) => wholeFile)
            .map(({ file }) => file))].sort();

        expect(files).toEqual([
            'test/unit/desktop/rendererSiblingSwitchHistory.test.jsx',
            'test/unit/i18n/watchNamespace.test.js',
            'test/unit/popup/backgroundRouter.integration.test.jsx',
            'test/unit/site_request/newerWalletNeeded.test.jsx',
            'test/unit/web/demoRequestHosts.test.jsx',
            'test/unit/web/walletAssociationFiles.test.js',
        ]);
    });
});
