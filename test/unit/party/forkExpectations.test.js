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
        expect(PARTY_FORK_EXPECTATIONS).toHaveLength(1505);
        expect(counts).toEqual({
            'PartyWallet parity row H1 intentionally hides XChain fee controls and Dogecoin replace-by-fee.': 18,
            'PartyWallet parity row FX25 intentionally explains that Counterparty refuses issuance changes after a description lock.': 1,
            'PartyWallet parity row FX15 intentionally labels protocol fees with Counterparty and Dogeparty assets.': 39,
            'PartyWallet parity row FX16 intentionally omits the unsupported Automatic Donations onboarding notice.': 27,
            'PartyWallet parity row H2 intentionally removes XChain-only lock controls.': 12,
            'PartyWallet parity row H3 intentionally removes XChain-only mint controls.': 35,
            'PartyWallet parity row H5 intentionally removes unsupported sweep choices.': 3,
            'PartyWallet parity row H7 intentionally removes unsupported dispenser fields.': 38,
            'PartyWallet parity row H8 intentionally removes unsupported dispenser owner actions.': 19,
            'PartyWallet parity row H19 intentionally adds the destroy tag field.': 2,
            'PartyWallet parity row H20 intentionally uses protocol broadcast fields and limits.': 7,
            'PartyWallet parity row X2 intentionally limits markets to protocol order flows.': 13,
            'PartyWallet parity row W1 intentionally wires web-only fork routes and replaces legacy XChain copy.': 13,
            'PartyWallet intentionally omits Litecoin from visible chain choices.': 330,
            'PartyWallet parity row H14 intentionally removes XChain-only history filters.': 1,
            'PartyWallet intentionally hides this XChain-only navigation surface.': 277,
            'PartyWallet intentionally routes public links through Tokenscan, mempool.space and dogechain.info instead of XChain Explorer, and gives regtest no explorer link.': 94,
            'PartyWallet parity row H15 intentionally removes unsupported settings controls.': 41,
            'PartyWallet parity row H6 intentionally enforces the protocol memo byte limit.': 6,
            'PartyWallet parity row H10 intentionally removes unsupported order controls.': 22,
            'PartyWallet intentionally replaces upstream product identity and association metadata.': 129,
            'PartyWallet intentionally replaces XChain service origins with protocol adapter origins.': 10,
            'PartyWallet intentionally disables implicit remote registry sync.': 14,
            'PartyWallet intentionally takes updates only from PartyWallet hosts.': 18,
            'PartyWallet injects its own window.partywallet provider and message channel so XChain Wallet is never mistaken for it.': 59,
            'PartyWallet replaces the explorer, encoder and hub fields with one Counterparty or Dogeparty server field.': 28,
            'PartyWallet numbers its own releases from 0.2.0, which matches unrelated version literals in upstream fixtures.': 1,
            'PartyWallet adds a fork-only live-balance E2E flow with an explicit startup opt-out.': 1,
            'PartyWallet intentionally passes the source address to protocol broadcasters.': 1,
            'PartyWallet intentionally prices through CoinGecko with a Kraken fallback instead of XChain explorer price endpoints.': 6,
            'PartyWallet intentionally replaces upstream demo holdings and activity with Counterparty and Dogeparty fixtures.': 3,
            'PartyWallet intentionally carries the source address through protocol broadcast calls.': 2,
            'PartyWallet fork-only coverage resolves an SDK deep path outside the upstream inventory.': 1,
            'PartyWallet intentionally disables polling services its protocol adapters do not support.': 1,
            'PartyWallet intentionally opens dispensers on the funding source address instead of deriving a separate address.': 11,
            'PartyWallet distinguishes a failed protocol balance read from degraded reachability before declaring balances unchecked.': 2,
            'PartyWallet intentionally offers only Counterparty and Dogeparty issuance controls in the token wizard.': 201,
            'PartyWallet intentionally sources fork-only Counterparty fair mint and protocol memo copy outside upstream locale catalogs.': 1,
            'PartyWallet intentionally removes XChain-only protocol fee and dispenser address preferences unsupported by Counterparty and Dogeparty.': 14,
            'PartyWallet intentionally offers a separate protocol memo for each multi-send recipient.': 1,
            'PartyWallet writes new backups with the .partywallet suffix while keeping legacy backups restorable.': 3,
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
            'test/unit/routes/BatchComposerForm.ownAddressPicker.test.jsx',
            'test/unit/routes/CreateOrderForm.receiveAt.test.jsx',
            'test/unit/routes/MintForm.approveRecheck.test.jsx',
            'test/unit/routes/PairSignerForm.addressType.test.jsx',
            'test/unit/routes/Receive.demoNetwork.test.jsx',
            'test/unit/routes/Send.encoderFieldErrors.test.jsx',
            'test/unit/routes/Send.pasteSchemeChain.test.jsx',
            'test/unit/routes/Send.spentCoinsRefresh.test.jsx',
            'test/unit/routes/Settings.adsSummary.test.jsx',
            'test/unit/routes/TokenAdminForm.lockState.test.jsx',
            'test/unit/routes/createToken.tickerGrammar.test.jsx',
            'test/unit/signers/hw-test-networks.test.js',
            'test/unit/site_request/newerWalletNeeded.test.jsx',
            'test/unit/web/demoRequestHosts.test.jsx',
        ]);
    });
});
