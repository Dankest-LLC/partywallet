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
        expect(PARTY_FORK_EXPECTATIONS).toHaveLength(1184);
        expect(counts).toEqual({
            'PartyWallet intentionally replaces upstream product identity and association metadata.': 104,
            'PartyWallet intentionally hides this XChain-only navigation surface.': 263,
            'PartyWallet intentionally omits Litecoin from visible chain choices.': 253,
            'PartyWallet intentionally replaces XChain service origins with protocol adapter origins.': 10,
            'PartyWallet intentionally disables implicit remote registry sync.': 11,
            'PartyWallet adds a fork-only live-balance E2E flow with an explicit startup opt-out.': 1,
            'PartyWallet intentionally takes updates only from PartyWallet hosts.': 14,
            'PartyWallet injects its own window.partywallet provider and message channel so XChain Wallet is never mistaken for it.': 59,
            'PartyWallet replaces the explorer, encoder and hub fields with one Counterparty or Dogeparty server field.': 25,
            'PartyWallet numbers its own releases from 0.2.0, which matches unrelated version literals in upstream fixtures.': 1,
            'PartyWallet intentionally routes public links through Tokenscan, mempool.space and dogechain.info instead of XChain Explorer, and gives regtest no explorer link.': 74,
            'PartyWallet intentionally passes the source address to protocol broadcasters.': 1,
            'PartyWallet intentionally carries the source address through protocol broadcast calls.': 2,
            'PartyWallet intentionally disables polling services its protocol adapters do not support.': 1,
            'PartyWallet intentionally prices through CoinGecko with a Kraken fallback instead of XChain explorer price endpoints.': 5,
            'PartyWallet intentionally replaces upstream demo holdings and activity with Counterparty and Dogeparty fixtures.': 2,
            'PartyWallet fork-only coverage resolves an SDK deep path outside the upstream inventory.': 1,
            'PartyWallet intentionally opens dispensers on the funding source address instead of deriving a separate address.': 8,
            'PartyWallet distinguishes a failed protocol balance read from degraded reachability before declaring balances unchecked.': 2,
            'PartyWallet intentionally offers only Counterparty and Dogeparty issuance controls in the token wizard.': 200,
            'PartyWallet parity row H1 intentionally hides XChain fee controls and Dogecoin replace-by-fee.': 9,
            'PartyWallet parity row H2 intentionally removes XChain-only lock controls.': 1,
            'PartyWallet parity row H3 intentionally removes XChain-only mint controls.': 1,
            'PartyWallet parity row H5 intentionally removes unsupported sweep choices.': 3,
            'PartyWallet parity row H6 intentionally enforces the protocol memo byte limit.': 1,
            'PartyWallet parity row H7 intentionally removes unsupported dispenser fields.': 31,
            'PartyWallet parity row H8 intentionally removes unsupported dispenser owner actions.': 10,
            'PartyWallet parity row H10 intentionally removes unsupported order controls.': 1,
            'PartyWallet parity row H14 intentionally removes XChain-only history filters.': 1,
            'PartyWallet parity row H15 intentionally removes unsupported settings controls.': 8,
            'PartyWallet parity row H19 intentionally adds the destroy tag field.': 2,
            'PartyWallet parity row H20 intentionally uses protocol broadcast fields and limits.': 6,
            'PartyWallet parity row X2 intentionally limits markets to protocol order flows.': 6,
            'PartyWallet parity row W1 intentionally wires web-only fork routes and replaces legacy XChain copy.': 13,
            'PartyWallet parity row FX25 intentionally explains that Counterparty refuses issuance changes after a description lock.': 1,
            'PartyWallet parity row FX15 intentionally labels protocol fees with Counterparty and Dogeparty assets.': 31,
            'PartyWallet parity row FX16 intentionally omits the unsupported Automatic Donations onboarding notice.': 22,
        });
    });

    it('marks only all-pin files for config-level exclusion', () => {
        const files = [...new Set(PARTY_FORK_EXPECTATIONS
            .filter(({ wholeFile }) => wholeFile)
            .map(({ file }) => file))].sort();

        expect(files).toEqual([
            'test/unit/bridge/sign-in-real-signing.test.js',
            'test/unit/desktop/rendererSiblingSwitchHistory.test.jsx',
            'test/unit/i18n/watchNamespace.test.js',
            'test/unit/popup/backgroundRouter.integration.test.jsx',
            'test/unit/routes/Receive.demoNetwork.test.jsx',
            'test/unit/routes/createToken.tickerGrammar.test.jsx',
            'test/unit/signers/hw-test-networks.test.js',
            'test/unit/site_request/newerWalletNeeded.test.jsx',
            'test/unit/web/demoRequestHosts.test.jsx',
            'test/unit/web/walletAssociationFiles.test.js',
        ]);
    });
});
