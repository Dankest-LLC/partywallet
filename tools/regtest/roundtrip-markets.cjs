// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.
'use strict';

async function runMarketRoundtrips({ sdk, nodeRpc, sleep, randTick, submit }) {
    // 9) ORDER v0 create / v2 edit / v1 cancel (PC-17). Funded by a free
    // XCHAIN MINT, which both provides the escrowed GIVE balance and pays
    // the order fees. Two corrections this leg proves against the live
    // indexer (both were latent wallet bugs the dev-mock SDK hid):
    //   - EXPIRATION is a wall-clock Unix timestamp, NOT a block count.
    //     Create AND edit set a real FUTURE Unix timestamp; a block count
    //     (e.g. 144) is < BLOCK_TIME and would index invalid "EXPIRATION
    //     (past)". Both indexing valid is the direct regression guard.
    //   - Cancel is ORDER VERSION 1 (ORDER_ACTION_INDEX), NOT a separate
    //     CANCEL action with OFFER_ACTION_INDEX (which the real SDK rejects
    //     UNKNOWN_ACTION). The v1 cancel indexing valid + flipping
    //     current_status to 'cancelled' proves the corrected wire.
    // GET side is native BTC (empty GET_TICK) - also exercises the native
    // COINPay-settled lane; we never match it, so it just stays open.
    console.log('\n=== ORDER v0 create / v2 edit / v1 cancel (PC-17) ===');
    const O = sdk.wallet.generateKeyPair();
    const addrO = sdk.wallet.deriveAddress(O.publicKeyHex, { type: 'p2wpkh' });
    const signerO = { wif: O.wif, pubkeyHex: O.publicKeyHex, address: addrO };
    console.log('  order signer O:', addrO);
    nodeRpc(['sendtoaddress', addrO, '5']);
    nodeRpc(['-generate', '3']);
    await sleep(6000);
    await submit(sdk, 'MINT for ORDER', 'MINT', { VERSION: '0', TICK: 'XCHAIN', AMOUNT: '500' }, signerO);
    await sleep(3000);
    // Future Unix timestamps derived from the node's own clock (regtest
    // block time tracks wall clock; mediantime is the safe lower bound the
    // indexer compares against).
    const chainNow = Number(JSON.parse(nodeRpc(['getblockchaininfo'])).mediantime);
    const createExp = String(chainNow + 30 * 86400);   // ~30 days out
    const editExp = String(chainNow + 7 * 86400);      // shortened to ~7 days
    const orderRes = await submit(sdk, 'ORDER v0 create', 'ORDER', {
        VERSION: '0', GIVE_COIN: 'BTC', GIVE_TICK: 'XCHAIN', GIVE_AMOUNT: '100', GIVE_OWNERSHIP: '0',
        GET_COIN: 'BTC', GET_TICK: '', GET_AMOUNT: '0.00100000', GET_OWNERSHIP: '0',
        GET_ADDRESS: addrO, EXPIRATION: createExp, ALLOW_LIST: '', BLOCK_LIST: '', MEMO: 'pc17 roundtrip',
    }, signerO);
    const createStatus = orderRes.indexed && (orderRes.indexed.status || orderRes.indexed.state);
    console.log(`  [ORDER v0] indexed status=${createStatus} (want valid; a block-count EXPIRATION would be "past")`);
    await sleep(3000);
    const findMyOrder = async () => {
        const resp = await sdk.getOrders(addrO, 'address').catch(() => null);
        const rows = resp && Array.isArray(resp.data) ? resp.data : (Array.isArray(resp) ? resp : []);
        const sorted = rows.slice().sort((a, b) => Number(b.action_index || 0) - Number(a.action_index || 0));
        return sorted.length ? String(sorted[0].action_index) : null;
    };
    const orderIdx = await findMyOrder();
    // getAction(idx).state.status is the lifecycle field, but it does NOT
    // promptly reflect a cancel (the order_statuses 'cancelled' row lags /
    // is not read by that path). The order_edits / order_cancels tables ARE
    // immediate and authoritative, so the edit/cancel proof (and the wallet's
    // My Orders status derivation) keys off those, not state.status.
    const detail = orderIdx ? await sdk.getAction(String(orderIdx)).catch(() => null) : null;
    const openStatus = detail && detail.state ? detail.state.status : null;
    console.log(`  read-back order idx=${orderIdx} state.status=${openStatus} give_remaining=${detail?.state?.give_remaining} (want index + open + full escrow)`);

    let editStatus = null; let cancelStatus = null; let editRowExp = null; let cancelRowFound = false;
    if (orderIdx) {
        // v2 edit: shorten EXPIRATION to another FUTURE Unix timestamp.
        const editRes = await submit(sdk, 'ORDER v2 edit', 'ORDER',
            { VERSION: '2', ORDER_ACTION_INDEX: orderIdx, EXPIRATION: editExp, MEMO: 'pc17 edit' }, signerO);
        editStatus = editRes.indexed && (editRes.indexed.status || editRes.indexed.state);
        await sleep(3000);
        const edits = await sdk.getOrderEdits(addrO, 'address').catch(() => null);
        const editRow = (edits && Array.isArray(edits.data) ? edits.data : [])
            .find((r) => String(r.order_action_index) === orderIdx);
        editRowExp = editRow ? String(editRow.expiration) : null;
        console.log(`  [ORDER v2 edit] indexed status=${editStatus}; order_edits.expiration=${editRowExp} (want valid + ${editExp})`);
        // v1 cancel: ORDER_ACTION_INDEX, not a CANCEL action.
        const cancelRes = await submit(sdk, 'ORDER v1 cancel', 'ORDER',
            { VERSION: '1', ORDER_ACTION_INDEX: orderIdx, MEMO: 'pc17 cancel' }, signerO);
        cancelStatus = cancelRes.indexed && (cancelRes.indexed.status || cancelRes.indexed.state);
        await sleep(3000);
        const cancels = await sdk.getOrderCancels(addrO, 'address').catch(() => null);
        cancelRowFound = (cancels && Array.isArray(cancels.data) ? cancels.data : [])
            .some((r) => String(r.order_action_index) === orderIdx && String(r.status || 'valid') === 'valid');
        console.log(`  [ORDER v1 cancel] indexed status=${cancelStatus}; order_cancels row for #${orderIdx}=${cancelRowFound} (want valid + true)`);
    }
    const orderOk = createStatus === 'valid' && orderIdx != null && openStatus === 'open'
        && editStatus === 'valid' && editRowExp === editExp
        && cancelStatus === 'valid' && cancelRowFound === true;

    // 10) SWAP v0 create / v2 edit / v1 cancel (PC-18). SWAP is token-for-
    // token (no native coin), so the signer MINTs free XCHAIN (the GIVE
    // side + the ISSUE/SWAP fees) and ISSUEs a token to name on the GET
    // side; we never match it, so the swap just sits open. Proves the same
    // EXPIRATION-is-Unix + cancel-is-v1/edit-is-v2 semantics as ORDER, on
    // the SWAP action's own tables (swap_edits / swap_cancels).
    console.log('\n=== SWAP v0 create / v2 edit / v1 cancel (PC-18) ===');
    const W = sdk.wallet.generateKeyPair();
    const addrW = sdk.wallet.deriveAddress(W.publicKeyHex, { type: 'p2wpkh' });
    const signerW = { wif: W.wif, pubkeyHex: W.publicKeyHex, address: addrW };
    console.log('  swap signer W:', addrW);
    nodeRpc(['sendtoaddress', addrW, '5']);
    nodeRpc(['-generate', '3']);
    await sleep(6000);
    await submit(sdk, 'MINT for SWAP', 'MINT', { VERSION: '0', TICK: 'XCHAIN', AMOUNT: '500' }, signerW);
    await sleep(3000);
    const swTick = randTick('SW');
    await submit(sdk, 'ISSUE swap-get', 'ISSUE',
        { VERSION: '0', TICK: swTick, MAX_SUPPLY: '1000', MINT_SUPPLY: '1000', DECIMALS: '0', DESCRIPTION: 'swap get token' },
        signerW);
    await sleep(3000);
    const swNow = Number(JSON.parse(nodeRpc(['getblockchaininfo'])).mediantime);
    const swCreateExp = String(swNow + 30 * 86400);
    const swEditExp = String(swNow + 7 * 86400);
    const swapRes = await submit(sdk, 'SWAP v0 create', 'SWAP', {
        VERSION: '0', GIVE_COIN: 'BTC', GIVE_TICK: 'XCHAIN', GIVE_AMOUNT: '100', GIVE_OWNERSHIP: '0',
        GET_COIN: 'BTC', GET_TICK: swTick, GET_AMOUNT: '50', GET_OWNERSHIP: '0',
        GET_ADDRESS: addrW, EXPIRATION: swCreateExp, ALLOW_LIST: '', BLOCK_LIST: '', MEMO: 'pc18 roundtrip',
    }, signerW);
    const swCreateStatus = swapRes.indexed && (swapRes.indexed.status || swapRes.indexed.state);
    console.log(`  [SWAP v0] indexed status=${swCreateStatus} (want valid; a block-count EXPIRATION would be "past")`);
    await sleep(3000);
    const findMySwap = async () => {
        const resp = await sdk.getSwaps(addrW, 'address').catch(() => null);
        const rows = resp && Array.isArray(resp.data) ? resp.data : (Array.isArray(resp) ? resp : []);
        const sorted = rows.slice().sort((a, b) => Number(b.action_index || 0) - Number(a.action_index || 0));
        return sorted.length ? String(sorted[0].action_index) : null;
    };
    const swapIdx = await findMySwap();
    const swDetail = swapIdx ? await sdk.getAction(String(swapIdx)).catch(() => null) : null;
    const swOpenStatus = swDetail && swDetail.state ? swDetail.state.status : null;
    console.log(`  read-back swap idx=${swapIdx} state.status=${swOpenStatus} (want index + open)`);

    let swEditStatus = null; let swEditRowExp = null; let swCancelStatus = null; let swCancelRowFound = false;
    if (swapIdx) {
        const swEditRes = await submit(sdk, 'SWAP v2 edit', 'SWAP',
            { VERSION: '2', SWAP_ACTION_INDEX: swapIdx, EXPIRATION: swEditExp, MEMO: 'pc18 edit' }, signerW);
        swEditStatus = swEditRes.indexed && (swEditRes.indexed.status || swEditRes.indexed.state);
        await sleep(3000);
        const swEdits = await sdk.getSwapEdits(addrW, 'address').catch(() => null);
        const swEditRow = (swEdits && Array.isArray(swEdits.data) ? swEdits.data : [])
            .find((r) => String(r.swap_action_index) === swapIdx);
        swEditRowExp = swEditRow ? String(swEditRow.expiration) : null;
        console.log(`  [SWAP v2 edit] indexed status=${swEditStatus}; swap_edits.expiration=${swEditRowExp} (want valid + ${swEditExp})`);
        const swCancelRes = await submit(sdk, 'SWAP v1 cancel', 'SWAP',
            { VERSION: '1', SWAP_ACTION_INDEX: swapIdx, MEMO: 'pc18 cancel' }, signerW);
        swCancelStatus = swCancelRes.indexed && (swCancelRes.indexed.status || swCancelRes.indexed.state);
        await sleep(3000);
        const swCancels = await sdk.getSwapCancels(addrW, 'address').catch(() => null);
        swCancelRowFound = (swCancels && Array.isArray(swCancels.data) ? swCancels.data : [])
            .some((r) => String(r.swap_action_index) === swapIdx && String(r.status || 'valid') === 'valid');
        console.log(`  [SWAP v1 cancel] indexed status=${swCancelStatus}; swap_cancels row for #${swapIdx}=${swCancelRowFound} (want valid + true)`);
    }
    const swapOk = swCreateStatus === 'valid' && swapIdx != null && swOpenStatus === 'open'
        && swEditStatus === 'valid' && swEditRowExp === swEditExp
        && swCancelStatus === 'valid' && swCancelRowFound === true;

    // 11) DISPENSER v0 token-priced create (PC-20). Proves the two field-set
    // additions that are new at CREATE: a TOKEN-priced lane (GET_TICK +
    // GET_AMOUNT, vs the coin-only lane the form had) and a Unix EXPIRATION
    // (block counts would index "past"). MINT XCHAIN gives the dispensed
    // token + fees; ISSUE a second token to name on the GET (payment) side.
    console.log('\n=== DISPENSER v0 token-priced create (PC-20) ===');
    const D = sdk.wallet.generateKeyPair();
    const addrD = sdk.wallet.deriveAddress(D.publicKeyHex, { type: 'p2wpkh' });
    const signerD = { wif: D.wif, pubkeyHex: D.publicKeyHex, address: addrD };
    console.log('  dispenser signer D:', addrD);
    nodeRpc(['sendtoaddress', addrD, '5']);
    nodeRpc(['-generate', '3']);
    await sleep(6000);
    await submit(sdk, 'MINT for DISPENSER', 'MINT', { VERSION: '0', TICK: 'XCHAIN', AMOUNT: '500' }, signerD);
    await sleep(3000);
    const dPayTick = randTick('DP');
    await submit(sdk, 'ISSUE pay-token', 'ISSUE',
        { VERSION: '0', TICK: dPayTick, MAX_SUPPLY: '1000', MINT_SUPPLY: '1000', DECIMALS: '0', DESCRIPTION: 'dispenser pay token' },
        signerD);
    await sleep(3000);
    const dNow = Number(JSON.parse(nodeRpc(['getblockchaininfo'])).mediantime);
    const dExp = String(dNow + 30 * 86400);
    const dispRes = await submit(sdk, 'DISPENSER v0 (token-priced)', 'DISPENSER', {
        VERSION: '0', GIVE_COIN: 'BTC', GIVE_TICK: 'XCHAIN', GIVE_AMOUNT: '10', GIVE_ESCROW: '100',
        GET_COIN: 'BTC', GET_TICK: dPayTick, GET_AMOUNT: '5', EXPIRATION: dExp, MEMO: 'pc20 token-priced',
    }, signerD);
    const dCreateStatus = dispRes.indexed && (dispRes.indexed.status || dispRes.indexed.state);
    console.log(`  [DISPENSER v0] indexed status=${dCreateStatus} (want valid; a block-count EXPIRATION would be "past")`);
    await sleep(3000);
    const dispRows = await sdk.getDispensers(addrD, 'address').catch(() => null);
    const dRows = dispRows && Array.isArray(dispRows.data) ? dispRows.data : (Array.isArray(dispRows) ? dispRows : []);
    const dRow = dRows.slice().sort((a, b) => Number(b.action_index || 0) - Number(a.action_index || 0))[0];
    const dGetTick = dRow ? String(dRow.get_tick || '') : '';
    // The getDispensers LIST projection omits expiration; read it off the
    // per-action detail (getAction) instead, like the ORDER leg.
    const dAction = dRow ? await sdk.getAction(String(dRow.action_index)).catch(() => null) : null;
    const dDetail = dAction && dAction.data && !Array.isArray(dAction.data) ? dAction.data : dAction;
    const dRowExp = dDetail ? String((dDetail.state && dDetail.state.expiration) || dDetail.expiration || '') : '';
    console.log(`  read-back dispenser give_tick=${dRow?.give_tick} get_tick=${dGetTick} expiration=${dRowExp} (want XCHAIN / ${dPayTick} / ${dExp})`);
    const dispOk = dCreateStatus === 'valid' && dRow != null
        && String(dRow.give_tick) === 'XCHAIN' && dGetTick === dPayTick && dRowExp === dExp;

    // 12) ADDRESS v0 preferences (PC-32). Non-default values on all three
    // fields so the read-back proves real writes, not defaults: destroy-fee
    // (1), memo-required (1), anyone-may-dispense (2). Read-back replays the
    // consensus fold the wallet's currentAddressPreferences mirrors.
    console.log('\n=== ADDRESS v0 preferences (PC-32) ===');
    const addrRes = await submit(sdk, 'ADDRESS v0 prefs', 'ADDRESS', {
        VERSION: '0', FEE_PREFERENCE: '1', REQUIRE_MEMO: '1', DISPENSER_PREFERENCE: '2', MEMO: 'pc32 prefs',
    }, signerD);
    const aStatus = addrRes.indexed && (addrRes.indexed.status || addrRes.indexed.state);
    console.log(`  [ADDRESS v0] indexed status=${aStatus} (want valid)`);
    await sleep(3000);
    const aResp = await sdk.getAddresses(addrD, 'address').catch(() => null);
    const aRows = (aResp && Array.isArray(aResp.data) ? aResp.data : (Array.isArray(aResp) ? aResp : []))
        .filter((r) => String(r.status || '') === 'valid')
        .sort((x, y) => Number(x.action_index || 0) - Number(y.action_index || 0));
    const aLast = aRows.length ? aRows[aRows.length - 1] : null;
    console.log(`  read-back fold: fee=${aLast?.fee_preference} require_memo=${aLast?.require_memo} dispenser=${aLast?.dispenser_preference} (want 1/1/2)`);
    const addrOk = aStatus === 'valid' && aLast != null
        && Number(aLast.fee_preference) === 1
        && Number(aLast.require_memo) === 1
        && Number(aLast.dispenser_preference) === 2;


    return { orderOk, swapOk, dispOk, addrOk, aStatus };
}

module.exports = { runMarketRoundtrips };
