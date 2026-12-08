// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// PW-054: a plain DOGE send shows as pending in History after broadcast and reaches confirmed once its block is mined.
import { test, expect, ui } from '../../party-regtest/fixture.js';
import { expectNativeSendLanded } from '../../party-regtest/assert.js';

test('a plain DOGE send is pending after broadcast and confirmed after mining', async ({ party }) => {
    const p = party.protocols.dogeparty;
    const { page } = party;
    const to = p.recipient();
    await party.openForm('Send', 'dogeparty');
    await ui.chooseAsset(page, { coin: p.coin, asset: p.native });
    await page.getByLabel('To', { exact: true }).fill(to);
    await page.getByRole('textbox', { name: /^Amount/ }).fill('3.25');
    const sent = await party.submitAndApprove('Send', p.coin);

    await ui.gotoSection(page, 'History');
    const pendingRows = page.locator('[data-pending-state]');
    const stillPending = page.locator('[data-pending-state]:not([data-pending-state="confirmed"])');
    await expect(pendingRows.first()).toBeVisible({ timeout: 60_000 });

    await p.mineAndSync();
    await expectNativeSendLanded({ coin: p.coin, txid: sent.txid, to, amount: '3.25' });
    // The list stays open on History: the row must leave Pending without reopening it.
    await expect(stillPending).toHaveCount(0, { timeout: 120_000 });
    console.log('[party-regtest] rows still labelled confirmed-by-record: ' + (await pendingRows.count()));
    console.log(`[party-regtest] open History list cleared the Pending row for ${sent.txid} after mining`);
});
