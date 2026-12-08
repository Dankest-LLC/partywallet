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
    await expect(pendingRows.first()).toBeVisible({ timeout: 60_000 });

    await p.mineAndSync();
    await expectNativeSendLanded({ coin: p.coin, txid: sent.txid, to, amount: '3.25' });
    // The watcher polls every 10 s and persists the confirmation before it stops.
    // The open list is not asserted live: the row is read again each time History is reopened.
    const livePending = await pendingRows.count();
    await expect.poll(async () => {
        await ui.gotoSection(page, 'Home');
        await ui.gotoSection(page, 'History');
        await expect(page.getByRole('heading', { name: 'History', exact: true })).toBeVisible();
        return pendingRows.count();
    }, { timeout: 120_000, intervals: [10_000] }).toBe(0);
    console.log(`[party-regtest] History list still pending right after mining (open list): ${livePending}`);
    console.log(`[party-regtest] plain DOGE send ${sent.txid} left Pending in History after mining`);
});
