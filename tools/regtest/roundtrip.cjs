#!/usr/bin/env node
// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.
/*
 * tools/regtest/roundtrip.cjs - reusable funded-signer regtest round-trip
 * driver (spec §14). Drives the live upstream BTC regtest stack:
 * funds a fresh key from the node wallet, then runs each action through the
 * full create -> encode -> sign -> broadcast -> confirm -> read-back cycle
 * via the SDK's submitAction, so a flow's honest end-to-end path can be
 * exercised against a real indexer (not a mock).
 *
 * Prereqs:
 *   - The upstream regtest stack reachable at the descriptor ports
 *     (explorer 18080, encoder BTC 3023, hub 10000). On the Mac, bring up
 *     the SSH tunnel from tools/regtest/README.md first, and confirm with
 *     `bash tools/regtest/bootstrap.sh`.
 *   - SSH access to the host running the bitcoind regtest node, for funding.
 *
 * Config (env):
 *   XCHAIN_REGTEST_SSH        ssh host alias for the node box (default: localhost)
 *   XCHAIN_REGTEST_NODE       node container name (default: xchain-node-bitcoin-regtest-node)
 *   XCHAIN_REGTEST_EXPLORER_PORT / _ENCODER_PORT / _HUB_PORT  (defaults 18080/3023/10000)
 *   XCHAIN_SDK_PATH           path to the xchain-sdk package (default: sibling ../xchain-sdk)
 *
 * WIFs generated here are throwaway regtest keys; still never printed.
 *
 * KNOWN LIMITATION: issuing a named token requires the XCHAIN protocol fee,
 * which a freshly funded BTC-only key does not hold, so the ISSUE below
 * indexes invalid and the follow-on token SEND has nothing to move. Both
 * still exercise the compose/fund/broadcast path (that is what this driver
 * proves). To premine a real test token for token-transfer verification,
 * extend submitToken() to run the native-fee preflight (sdk.nativeFeePreflight
 * -> fold FEE_DESTINATION into customOutputs), the same path the wallet's
 * composeForConfirm uses. Marked TODO below.
 */
'use strict';

const { createRoundtripContext, runCoreRoundtrips } = require('./roundtrip-core.cjs');
const { runMarketRoundtrips } = require('./roundtrip-markets.cjs');
const { runAdvancedRoundtrips } = require('./roundtrip-advanced.cjs');

async function main() {
    const context = createRoundtripContext();
    const core = await runCoreRoundtrips(context);
    const markets = await runMarketRoundtrips(context);
    const advanced = await runAdvancedRoundtrips(context, core);
    const { listOk, fileStatus, fileRejectOk, sweepOk, callbackOk, accessListOk, sleepOk } = core;
    const { orderOk, swapOk, dispOk, addrOk, aStatus } = markets;
    const { deployOk, asmStatus, wizardOk, wStatus } = advanced;

    console.log('\nDONE. LIST + max-size FILE + balance-moving SWEEP + callback config/execution + v5 access-list bind + tick pause/resume + ORDER create/edit/cancel + one-transaction fully-configured ISSUE are the indexed proofs; ISSUE/SEND prove compose+broadcast.');
    const fileOk = fileStatus === 'valid' && fileRejectOk;
    console.log(listOk && fileOk && sweepOk && callbackOk && accessListOk && sleepOk && orderOk && swapOk && dispOk && addrOk && deployOk && wizardOk
        ? 'RESULT: PASS (LIST + max-size FILE + over-ceiling reject + SWEEP + CALLBACK config/exec + ISSUE v5 access-list + SLEEP pause/resume + ORDER create/edit/cancel + SWAP create/edit/cancel + DISPENSER token-priced create + ADDRESS v0 prefs + CHUNKED DEPLOY + fully-configured ISSUE create)'
        : `RESULT: CHECK (listOk=${listOk} fileStatus=${fileStatus} fileRejectOk=${fileRejectOk} sweepOk=${sweepOk} callbackOk=${callbackOk} accessListOk=${accessListOk} sleepOk=${sleepOk} orderOk=${orderOk} swapOk=${swapOk} dispOk=${dispOk} addrOk=${addrOk} aStatus=${aStatus} deployOk=${deployOk} asmStatus=${asmStatus} wizardOk=${wizardOk} wStatus=${wStatus})`);
}

if (require.main === module) {
    main().catch((e) => { console.error('HARNESS ERROR:', e && e.stack ? e.stack : e); process.exit(1); });
}
