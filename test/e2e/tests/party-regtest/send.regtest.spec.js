// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Send on Counterparty and Dogeparty regtest, driven through the web UI of a production build.
//
// Each protocol: the form refuses a bad address and an over-balance amount at the right
// field, then sends the native coin and the protocol token through the confirm screen,
// and the recipient's balances are read back from the nodes and protocol APIs.
import { writeFileSync } from 'node:fs';
import { test, expect, ui, chain } from '../../party-regtest/fixture.js';
import { expectNativeSendLanded, expectTokenSendLanded } from '../../party-regtest/assert.js';

// Default mode, one worker: tests run in order and share the file's wallet. A failure restarts
// the worker, so the next test sets up a fresh key and wallet and still runs.

const AMOUNT = { BTC: '0.0123', XCP: '1.5', DOGE: '12.5', XDP: '0.25' };
const BAD_ADDRESS = { counterparty: 'bcrt1qnotarealaddress', dogeparty: 'nNotARealDogeAddress' };
const ADDRESS_MESSAGE = {
    counterparty: /This address has a typo\. Check it and try again\./,
    dogeparty: /This isn't a valid address\./,
};
const BALANCE_MESSAGE = /Amount exceeds the available balance\./;
const toField = (page) => page.getByLabel('To', { exact: true });
const amountField = (page) => page.getByRole('textbox', { name: /^Amount/ });

// Verified sends, kept for the control at the end of the file.
const landed = [];

for (const key of ['counterparty', 'dogeparty']) {
    test.describe(key === 'counterparty' ? 'Counterparty' : 'Dogeparty', () => {
        test('Send refuses a bad address at the To field', async ({ party }) => {
            const p = party.protocols[key];
            const { page } = party;
            party.tolerate('PW-SEND-LOOKUP', 'the Send form can ask the API for dispensers at the invalid To address (HTTP 400)',
                (c) => /status of 400\b/.test(c.text) && c.url.includes(`/v2/addresses/${BAD_ADDRESS[key]}/dispensers`));
            await party.openForm('Send', key);
            await ui.chooseAsset(page, { coin: p.coin, asset: p.native });
            await toField(page).fill(BAD_ADDRESS[key]);
            await amountField(page).fill('0.1');
            await page.getByRole('main').getByRole('button', { name: 'Send', exact: true }).last().click();
            await expect(toField(page)).toHaveAttribute('aria-invalid', 'true');
            await expect(toField(page)).toHaveAccessibleDescription(ADDRESS_MESSAGE[key]);
            await expect(page.getByTestId('confirm-modal')).toHaveCount(0);
            // Let a pending lookup of the bad address land inside this test, then clear the
            // field so the kept draft does not repeat the lookup when the next test opens Send.
            await page.waitForResponse((r) => r.url().includes(`/addresses/${BAD_ADDRESS[key]}/`), { timeout: 10_000 }).catch(() => {});
            await toField(page).fill('', { timeout: 5000 }).catch(() => {});
            await amountField(page).fill('', { timeout: 5000 }).catch(() => {});
        });

        test('Send refuses an over-balance amount at the Amount field', async ({ party }) => {
            const p = party.protocols[key];
            const { page } = party;
            await party.openForm('Send', key);
            await ui.chooseAsset(page, { coin: p.coin, asset: p.native });
            await toField(page).fill(p.recipient());
            await amountField(page).fill('999999');
            const available = page.getByRole('main').getByRole('status').filter({ hasText: /available/ });
            await expect(available).toBeVisible();
            const typedAt = Date.now();
            // Strict: the field must name the problem before Send is pressed. A miss is an app bug,
            // reported with the balance text and the protocol traffic of this test attached.
            try {
                await expect(amountField(page)).toHaveAccessibleDescription(BALANCE_MESSAGE, { timeout: 30_000 });
            } catch (err) {
                const file = test.info().outputPath('over-balance-evidence.txt');
                writeFileSync(file, `Amount 999999 ${p.native}; "${(await available.innerText()).trim()}" shown; no field message after 30 s\n`
                    + `typed at ${new Date(typedAt).toISOString()}\n${party.requestsSince(typedAt - 15_000).join('\n')}\n`);
                await test.info().attach('over-balance-evidence.txt', { contentType: 'text/plain', path: file });
                throw err;
            }
            await page.getByRole('main').getByRole('button', { name: 'Send', exact: true }).last().click();
            await expect(page.getByTestId('confirm-modal')).toHaveCount(0);
            await expect(amountField(page)).toHaveAccessibleDescription(BALANCE_MESSAGE);
            test.info().annotations.push({ type: 'field message after', description: `${Date.now() - typedAt} ms` });
        });

        test('Send the native coin and the protocol token, then read them on chain', async ({ party }) => {
            const p = party.protocols[key];
            const { page } = party;
            const to = p.recipient();
            const sent = {};
            for (const asset of [p.native, p.token]) {
                await party.openForm('Send', key);
                await ui.chooseAsset(page, { coin: p.coin, asset });
                await toField(page).fill(to);
                await amountField(page).fill(AMOUNT[asset]);
                sent[asset] = await party.submitAndApprove('Send', p.coin);
                expect(sent[asset].confirmText).toContain(to);
            }
            await p.mineAndSync();
            await expectNativeSendLanded({ coin: p.coin, txid: sent[p.native].txid, to, amount: AMOUNT[p.native] });
            await expectTokenSendLanded({ protocol: key, txid: sent[p.token].txid, to, asset: p.token, amount: AMOUNT[p.token] });
            landed.push({ protocol: key, coin: p.coin, to, native: sent[p.native].txid, token: sent[p.token].txid });
            console.log(`[party-regtest] ${p.name} sends landed to ${to}: ${p.native} ${sent[p.native].txid}, ${p.token} ${sent[p.token].txid}`);
        });
    });
}

// CONTROL: passes only when its assertion fails. It runs the same chain assertion over the
// verified Counterparty BTC send but claims 0.0001 BTC more than was sent. Only that exact
// comparison failure is rethrown; any other outcome returns, which Playwright reports red
// as "Expected to fail, but passed".
const WRONG_BTC = '0.0124';
// eslint-disable-next-line no-control-regex
const plain = (s) => String(s ?? '').replace(/\u001b\[[0-9;]*m/g, '');

test('control: a wrong recipient balance fails the chain assertion', async () => {
    test.fail();
    let send = landed.find((s) => s.protocol === 'counterparty');
    if (!send) {
        // A failure earlier in the file restarted the worker and lost the UI send; make a real one from the node.
        const to = chain.freshRecipient().btcAddress;
        const native = await chain.btc('sendtoaddress', [to, Number(AMOUNT.BTC)]);
        await chain.mineBtcAndSync();
        send = { to, native };
        console.log(`[party-regtest] control: using node send ${native}`);
    }
    const sent = Math.round(Number(AMOUNT.BTC) * 1e8);
    const claimed = Math.round(Number(WRONG_BTC) * 1e8);
    try {
        await expectNativeSendLanded({ coin: 'bitcoin', txid: send.native, to: send.to, amount: WRONG_BTC });
    } catch (err) {
        const message = plain(err?.message);
        if (/output to bcrt1/.test(message) && message.includes(`Expected: ${claimed}`) && message.includes(`Received: ${sent}`)) {
            console.log(`[party-regtest] control caught the wrong balance: expected ${claimed}, chain holds ${sent} at ${send.to}`);
            throw err;
        }
        console.log(`[party-regtest] control failed for the wrong reason: ${message.split('\n')[0]}`);
        return;
    }
    console.log('[party-regtest] control: the chain assertion accepted a wrong balance');
});
