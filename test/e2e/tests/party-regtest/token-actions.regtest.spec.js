// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Broadcast, sweep, dividend and visible multi-recipient Send forms on both
// PartyWallet protocols. Every success is mined and read from protocol APIs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect, chain, ui } from '../../party-regtest/fixture.js';
import { expectTokenSendLanded } from '../../party-regtest/assert.js';
import {
    discardForm,
    expectBroadcast,
    expectDividend,
    expectIssuance,
    expectMultiSend,
    expectNoConfirm,
    expectSweep,
    openActionAs,
    submitTypedAction,
} from '../../party-regtest/token-actions-helpers.js';

test.describe.configure({ mode: 'serial' });

// Issuance, dividends and the sweep antispam fee all draw XCP from one address.
test.use({ partyFunding: { xcp: 20 } });

const states = {};
const TXID_LOG = path.join(process.env.PW_REGTEST_SCRATCH || path.join(os.tmpdir(), 'party-regtest'), 'txids.jsonl');
// Append one line per broadcast so the report can list form, chain and txid.
const logTxid = (protocol, result) => fs.appendFileSync(TXID_LOG, `${JSON.stringify({ test: test.info().title, chain: protocol, txid: result.txid })}\n`);
async function approveAndLog(party, protocol, ...args) {
    const result = await party.submitAndApprove(...args);
    logTxid(protocol, result);
    return result;
}
async function typedAndLog(party, protocol, ...args) {
    const result = await submitTypedAction(party, ...args);
    logTxid(protocol, result);
    return result;
}
const BROADCAST_MESSAGE = 'PartyWallet regtest announcement';
const LONG_BROADCAST_MESSAGE = 'PartyWallet regtest long announcement '.padEnd(120, '0123456789');
const BROADCAST_VALUE = '123.5';
const BROADCAST_FEE = '0.01';
const BROADCAST_TIME = '2026-01-02T03:04';
const DIVIDEND_AMOUNT = '0.01';
const HOLDER_AMOUNT = '10';

const main = (page) => page.getByRole('main');
const amountField = (page, name = /^Amount/) => main(page).getByRole('textbox', { name });
const tokenButton = (page, label) => main(page).getByRole('button', { name: new RegExp(`^${label}:`) });
const submit = (page, name) => main(page).getByRole('button', { name, exact: true }).last();
// Field errors render with a leading "! " glyph and may carry a trailing hint sentence.
const described = (text) => new RegExp(`^(?:! )?${text.replace(/[.*+?^${}()|[\]\\]/g, (c) => `\\${c}`)}(?:\\s|$)`);
const formatAmount = (value) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }).format(Number(value));

// The All actions page lists no Issue token entry on this build (PW-NEW-ISSUE-HIDDEN), so open it from the wallet menu.
async function openIssueForm(page, p) {
    const done = main(page).getByRole('button', { name: 'Done', exact: true });
    if (await done.isVisible().catch(() => false)) await done.click();
    await ui.openMenuItem(page, 'Create a token');
    await ui.chooseNetwork(page, p.coin);
    await ui.chooseFrom(page, p.address);
}

async function issueHolderState(party, protocol) {
    const p = await party.useChain(protocol);
    const { page } = party;
    if (protocol === 'dogeparty') {
        await chain.fundDogecoinSide(p.address, { dogeEach: 1, dogeCount: 1, xdp: 3 });
    }
    const asset = chain.randomAssetName();
    const holder = p.recipient();
    // The app asks the API about its own just-issued asset before the block is mined (HTTP 404, the wallet then shows the pending token).
    party.tolerate('PW-PENDING-ASSET-LOOKUP', 'a lookup of the unmined issued asset returns 404', (c) => /404/.test(c.text) && `${c.text} ${c.url}`.includes(asset));

    await openIssueForm(page, p);
    await main(page).getByRole('textbox', { name: 'Ticker', exact: true }).fill(asset);
    await main(page).getByRole('button', { name: /^Quantity/ }).click();
    await main(page).getByRole('textbox', { name: /^Quantity/ }).fill('100');
    const issued = await approveAndLog(party, protocol, 'Issue Token', p.coin);
    expect(issued.confirmText).toContain(asset);
    expect(issued.confirmText).toContain('100');
    await p.mineAndSync();
    await expectIssuance({ protocol, txid: issued.txid, asset, quantity: '100', divisible: true });

    await page.reload();
    await ui.unlockIfLocked(page, { waitMs: 120_000 });
    await ui.openFormAs(page, 'Send', { coin: p.coin, address: p.address });
    await ui.chooseAsset(page, { coin: p.coin, asset });
    await page.getByLabel('To', { exact: true }).fill(holder);
    await amountField(page).fill(HOLDER_AMOUNT);
    const sent = await approveAndLog(party, protocol, 'Send', p.coin);
    expect(sent.confirmText).toContain(holder);
    expect(sent.confirmText).toContain(asset);
    await p.mineAndSync();
    await expectTokenSendLanded({ protocol, txid: sent.txid, to: holder, asset, amount: HOLDER_AMOUNT });
    states[protocol] = { asset, holder };
}

async function broadcastRefusal(party, protocol) {
    const p = await party.useChain(protocol);
    const { page } = party;
    await openActionAs(page, 'Announce', { coin: p.coin, address: p.address });
    const message = main(page).getByRole('textbox', { name: 'Message', exact: true });
    const feed = page.getByLabel('Feed value', { exact: true });
    const fraction = page.getByLabel('Fee fraction', { exact: true });
    const timestamp = page.getByLabel('Timestamp', { exact: true });

    await submit(page, 'Announce').click();
    await expect(message).toHaveAccessibleDescription(described('Message is required.'));
    await expectNoConfirm(page);

    await message.fill('valid message');
    await feed.fill('not-a-number');
    await expect(feed).toHaveAccessibleDescription(described('Feed value must be a decimal number.'));
    await submit(page, 'Announce').click();
    await expectNoConfirm(page);

    await feed.fill('-1');
    await fraction.fill('2');
    await expect(fraction).toHaveAccessibleDescription(described('Fee fraction must be between 0 and 1.'));
    await submit(page, 'Announce').click();
    await expectNoConfirm(page);

    await fraction.fill('0');
    await timestamp.fill('');
    await expect(timestamp).toHaveAccessibleDescription(described('Enter a valid broadcast date and time.'));
    await submit(page, 'Announce').click();
    await expectNoConfirm(page);
    await discardForm(page);
}

async function broadcastSuccess(party, protocol, message = BROADCAST_MESSAGE, time = BROADCAST_TIME) {
    const p = await party.useChain(protocol);
    const { page } = party;
    await openActionAs(page, 'Announce', { coin: p.coin, address: p.address });
    await main(page).getByRole('textbox', { name: 'Message', exact: true }).fill(message);
    await page.getByLabel('Feed value', { exact: true }).fill(BROADCAST_VALUE);
    await page.getByLabel('Fee fraction', { exact: true }).fill(BROADCAST_FEE);
    await page.getByLabel('Timestamp', { exact: true }).fill(time);
    const timestamp = Math.floor(new Date(time).getTime() / 1000);
    const result = await approveAndLog(party, protocol, 'Announce', p.coin);
    expect(result.confirmText).toContain(message);
    expect(result.confirmText).toContain(p.address);
    await p.mineAndSync();
    await expectBroadcast({
        protocol,
        txid: result.txid,
        source: p.address,
        text: message,
        value: Number(BROADCAST_VALUE),
        feeFraction: Number(BROADCAST_FEE),
        timestamp,
    });
}

async function dividendRefusal(party, protocol) {
    const p = await party.useChain(protocol);
    const { page } = party;
    const state = states[protocol];
    await openActionAs(page, 'Pay dividend', { coin: p.coin, address: p.address });
    const holderToken = tokenButton(page, 'Holder-of token');
    const dividendToken = tokenButton(page, 'Dividend token');
    const amount = amountField(page, /^Per-unit amount/);

    await submit(page, 'Pay Dividend').click();
    await expect(holderToken).toHaveAccessibleDescription(described('Holder-of token is required.'));
    await expect(dividendToken).toHaveAccessibleDescription(described('Dividend token is required.'));
    await expect(amount).toHaveAccessibleDescription(described('Per-unit amount is required.'));
    await expectNoConfirm(page);

    await ui.chooseAsset(page, { coin: p.coin, asset: state.asset, label: /^Holder-of token: / });
    await ui.chooseAsset(page, { coin: p.coin, asset: p.token, label: /^Dividend token: / });
    await amount.fill('0');
    await submit(page, 'Pay Dividend').click();
    await expect(amount).toHaveAccessibleDescription(described('Per-unit amount must be greater than zero.'));
    await expectNoConfirm(page);

    await amount.fill('999');
    await expect(page.getByTestId('dividend-cost-preview')).toBeVisible({ timeout: 60_000 });
    const read = protocol === 'counterparty' ? chain.cpBalance : chain.xdpBalance;
    const balance = (await read(p.address, p.token)) / 1e8;
    // Counterparty reserves a 0.0002 XCP protocol fee per payout holder (1 holder, 10 units) before the per-unit cap.
    const maxPerUnit = protocol === 'counterparty' ? (balance - 0.0002 * 1) / 10 : balance / 10;
    // Submit only once the form shows the balance it checks against, or the check can run before it is known.
    await expect(main(page).getByText(`${formatAmount(balance)} ${p.token} available · up to ${formatAmount(maxPerUnit)} per unit`, { exact: true })).toBeVisible();
    await submit(page, 'Pay Dividend').click();
    const expected = protocol === 'counterparty'
        ? `Total token cost is ~9,990.0002 ${p.token}: 9,990 payout + 0.0002 protocol fee, but this address holds ${formatAmount(balance)} ${p.token}. Up to ${formatAmount(maxPerUnit)} per unit is payable.`
        : `This pays ~9,990 ${p.token} in total, more than the ${formatAmount(balance)} ${p.token} this address holds. Up to ${formatAmount(maxPerUnit)} per unit is payable.`;
    await expect(amount).toHaveAccessibleDescription(described(expected));
    await expectNoConfirm(page);
    await discardForm(page);
}

async function dividendSuccess(party, protocol) {
    const p = await party.useChain(protocol);
    const { page } = party;
    const state = states[protocol];
    const read = protocol === 'counterparty' ? chain.cpBalance : chain.xdpBalance;
    const before = await read(state.holder, p.token);
    await openActionAs(page, 'Pay dividend', { coin: p.coin, address: p.address });
    await ui.chooseAsset(page, { coin: p.coin, asset: state.asset, label: /^Holder-of token: / });
    await ui.chooseAsset(page, { coin: p.coin, asset: p.token, label: /^Dividend token: / });
    await amountField(page, /^Per-unit amount/).fill(DIVIDEND_AMOUNT);
    await expect(page.getByTestId('dividend-cost-preview')).toBeVisible({ timeout: 60_000 });
    const result = await approveAndLog(party, protocol, 'Pay Dividend', p.coin);
    // The confirm screen shows the total sent (0.01 per unit x 10 units), the holders row, the per-unit amount and the source.
    expect(result.confirmText).toContain(`You send ${formatAmount(Number(DIVIDEND_AMOUNT) * Number(HOLDER_AMOUNT))} ${p.token}`);
    expect(result.confirmText).toContain(`Holders of ${state.asset}`);
    expect(result.confirmText).toContain(`Per-unit amount ${DIVIDEND_AMOUNT}`);
    expect(result.confirmText).toContain(p.address);
    await p.mineAndSync();
    await expectDividend({
        protocol,
        txid: result.txid,
        source: p.address,
        asset: state.asset,
        dividendAsset: p.token,
        amount: DIVIDEND_AMOUNT,
        recipient: state.holder,
        recipientUnits: Number(HOLDER_AMOUNT),
        before,
    });
}

// The form's own Max control picks the per-unit amount, so the server (not this spec) judges the fee rule.
async function dividendLargestAmount(party, protocol) {
    await issueHolderState(party, protocol);
    const p = await party.useChain(protocol);
    const { page } = party;
    const state = states[protocol];
    const read = protocol === 'counterparty' ? chain.cpBalance : chain.xdpBalance;
    const before = await read(state.holder, p.token);
    await openActionAs(page, 'Pay dividend', { coin: p.coin, address: p.address });
    await ui.chooseAsset(page, { coin: p.coin, asset: state.asset, label: /^Holder-of token: / });
    await ui.chooseAsset(page, { coin: p.coin, asset: p.token, label: /^Dividend token: / });
    const field = amountField(page, /^Per-unit amount/);
    const max = main(page).getByRole('button', { name: 'Use max available amount', exact: true });
    await expect(max).toBeVisible({ timeout: 60_000 });
    await max.click();
    await expect(field).not.toHaveValue('', { timeout: 30_000 });
    const filled = (await field.inputValue()).replace(/,/g, '');
    console.log(`[party-regtest] PW-MAX-FILLED per-unit amount ${filled}`);
    expect(Number(filled)).toBeGreaterThan(0);
    await expect(page.getByTestId('dividend-cost-preview')).toBeVisible({ timeout: 60_000 });
    const result = await approveAndLog(party, protocol, 'Pay Dividend', p.coin);
    expect(result.confirmText).toContain(`Holders of ${state.asset}`);
    await p.mineAndSync();
    await expectDividend({
        protocol,
        txid: result.txid,
        source: p.address,
        asset: state.asset,
        dividendAsset: p.token,
        amount: filled,
        recipient: state.holder,
        recipientUnits: Number(HOLDER_AMOUNT),
        before,
    });
}

async function dividendConfirmNamesHolder(party, protocol) {
    const p = await party.useChain(protocol);
    const { page } = party;
    const state = states[protocol];
    const mark = party.log.broadcasts.length;
    await openActionAs(page, 'Pay dividend', { coin: p.coin, address: p.address });
    await ui.chooseAsset(page, { coin: p.coin, asset: state.asset, label: /^Holder-of token: / });
    await ui.chooseAsset(page, { coin: p.coin, asset: p.token, label: /^Dividend token: / });
    await amountField(page, /^Per-unit amount/).fill(DIVIDEND_AMOUNT);
    await expect(page.getByTestId('dividend-cost-preview')).toBeVisible({ timeout: 60_000 });
    await submit(page, 'Pay Dividend').click();
    const modal = page.getByTestId('confirm-modal');
    await expect(modal).toBeVisible({ timeout: 120_000 });
    await expect(page.getByTestId('confirm-checking')).toHaveCount(0, { timeout: 120_000 });
    const text = (await modal.innerText()).replace(/\s+/g, ' ');
    // Leave without approving: nothing is broadcast, and a reload clears the form.
    await page.keyboard.press('Escape');
    await page.reload();
    await ui.unlockIfLocked(page, { waitMs: 120_000 });
    expect(party.log.broadcasts.length).toBe(mark);
    expect(text).toContain(state.asset);
}

async function addMultiRecipient(page, p, asset, leg) {
    await main(page).getByRole('button', { name: 'Add Recipient', exact: true }).click();
    const editor = page.getByTestId('send-multi-editor');
    await editor.getByLabel('To', { exact: true }).fill(leg.to);
    await ui.chooseAsset(page, { coin: p.coin, asset, label: /^Token: / });
    await editor.getByRole('textbox', { name: /^Amount/ }).fill(leg.amount);
    await editor.getByLabel('Memo', { exact: true }).fill(leg.memo);
    await editor.getByRole('button', { name: 'Add', exact: true }).click();
}

async function sendRefusal(party, protocol) {
    const p = await party.useChain(protocol);
    const { page } = party;
    const state = states[protocol];
    await ui.openFormAs(page, 'Send', { coin: p.coin, address: p.address });
    await main(page).getByRole('tab', { name: 'Multi', exact: true }).click();
    await main(page).getByRole('button', { name: 'Add Recipient', exact: true }).click();
    const editor = page.getByTestId('send-multi-editor');
    const to = editor.getByLabel('To', { exact: true });
    const token = editor.getByRole('button', { name: /^Token:/ });
    const amount = editor.getByRole('textbox', { name: /^Amount/ });

    await editor.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(to).toHaveAccessibleDescription(described('Enter the recipient address.'));
    await expect(token).toHaveAccessibleDescription(described('Choose a token.'));
    await expect(amount).toHaveAccessibleDescription(described('Enter an amount.'));
    await expectNoConfirm(page);

    const bad = protocol === 'counterparty' ? 'bcrt1qnotarealaddress' : 'nNotARealDogeAddress';
    await to.fill(bad);
    await ui.chooseAsset(page, { coin: p.coin, asset: state.asset, label: /^Token: / });
    await amount.fill('1');
    await editor.getByRole('button', { name: 'Add', exact: true }).click();
    const addressMessage = protocol === 'counterparty'
        ? 'This address has a typo. Check it and try again.'
        : "This isn't a valid address.";
    await expect(to).toHaveAccessibleDescription(described(addressMessage));
    await expectNoConfirm(page);

    await to.fill(p.recipient());
    await amount.fill('99999');
    await editor.getByRole('button', { name: 'Add', exact: true }).click();
    await submit(page, 'Send').click();
    await expect(page.getByTestId('send-multi-error')).toHaveText(/^!?\s*Amount exceeds the available balance\.$/);
    await expectNoConfirm(page);

    await main(page).getByRole('button', { name: /^Edit recipient 1:/ }).click();
    await main(page).getByRole('button', { name: 'Remove Recipient 1', exact: true }).click();
}

async function sendSuccess(party, protocol) {
    const p = await party.useChain(protocol);
    const { page } = party;
    const state = states[protocol];
    const legs = [
        { to: p.recipient(), amount: '1.25', memo: 'first recipient' },
        { to: p.recipient(), amount: '2.5', memo: 'second recipient' },
    ];
    const read = protocol === 'counterparty' ? chain.cpBalance : chain.xdpBalance;
    const before = await Promise.all(legs.map((leg) => read(leg.to, state.asset)));
    await ui.openFormAs(page, 'Send', { coin: p.coin, address: p.address });
    await main(page).getByRole('tab', { name: 'Multi', exact: true }).click();
    for (const leg of legs) await addMultiRecipient(page, p, state.asset, leg);
    const result = await approveAndLog(party, protocol, 'Send', p.coin);
    // The confirm screen shows one row per asset (total and recipient count) and the first memo; every leg is checked on the API below.
    expect(result.confirmText).toContain(`${state.asset} 3.75 to 2 recipients`);
    expect(result.confirmText).toContain(legs[0].memo);
    expect(result.confirmText).toContain(p.address);
    await p.mineAndSync();
    await expectMultiSend({ protocol, txid: result.txid, source: p.address, asset: state.asset, legs, before });
}

async function sweepRefusal(party, protocol) {
    const p = await party.useChain(protocol);
    const { page } = party;
    await openActionAs(page, 'Sweep address', { coin: p.coin, address: p.address });
    const destination = page.getByLabel('Destination address', { exact: true });
    await submit(page, 'Sweep').click();
    await expect(destination).toHaveAccessibleDescription(described('Destination address is required.'));
    await expectNoConfirm(page);

    await destination.fill(protocol === 'counterparty' ? 'bcrt1qnotarealaddress' : 'nNotARealDogeAddress');
    const invalid = protocol === 'counterparty'
        ? "This isn't a valid Bitcoin address. Check it for typos."
        : "This isn't a valid Dogecoin address. Check it for typos.";
    await expect(destination).toHaveAccessibleDescription(described(invalid));
    await submit(page, 'Sweep').click();
    await expectNoConfirm(page);

    await destination.fill(p.recipient());
    await main(page).getByRole('switch', { name: /^Token balances/ }).uncheck();
    await main(page).getByRole('switch', { name: /^Token ownerships/ }).uncheck();
    await submit(page, 'Sweep').click();
    await expect(main(page).getByText('Select at least one category to sweep.', { exact: true })).toBeVisible();
    await expectNoConfirm(page);
    await discardForm(page);
}

async function sweepSuccess(party, protocol) {
    const p = await party.useChain(protocol);
    const { page } = party;
    const state = states[protocol];
    const destination = p.recipient();
    // The Max dividend pays out all XCP; the sweep needs 0.012 XCP for its antispam fee.
    if (protocol === 'counterparty') await chain.fundBitcoinSide(p.address, { btcCount: 0, xcp: 1 });
    const memo = `sweep ${protocol}`;
    const read = protocol === 'counterparty' ? chain.cpBalance : chain.xdpBalance;
    const sourceBefore = await read(p.address, state.asset);
    const destinationBefore = await read(destination, state.asset);
    expect(sourceBefore).toBeGreaterThan(0);
    await openActionAs(page, 'Sweep address', { coin: p.coin, address: p.address });
    await page.getByLabel('Destination address', { exact: true }).fill(destination);
    await main(page).getByRole('button', { name: /^Memo/ }).click();
    await page.getByLabel('Memo', { exact: true }).fill(memo);
    const result = await typedAndLog(party, protocol, 'Sweep', 'SWEEP', p.coin);
    expect(result.confirmText).toContain(destination);
    expect(result.confirmText).toContain(p.address);
    // The sweep confirm shows the destination, source, memo, and irreversibility warning.
    expect(result.confirmText).toContain(memo);
    expect(result.confirmText.indexOf(memo)).toBeGreaterThan(result.confirmText.indexOf(p.address));
    expect(result.confirmText).toMatch(/can.t undo this/i);
    await p.mineAndSync();
    await expectSweep({
        protocol,
        txid: result.txid,
        source: p.address,
        destination,
        flags: 3,
        memo,
        asset: state.asset,
        sourceBefore,
        destinationBefore,
    });
}

test('broadcast counterparty: refuses missing and malformed announcement fields', async ({ party }) => {
    await broadcastRefusal(party, 'counterparty');
});

test('broadcast counterparty: records every announcement field in the API', async ({ party }) => {
    await broadcastSuccess(party, 'counterparty');
});

test('broadcast dogeparty: refuses missing and malformed announcement fields', async ({ party }) => {
    await broadcastRefusal(party, 'dogeparty');
});

test('broadcast dogeparty: records every announcement field in the API', async ({ party }) => {
    await broadcastSuccess(party, 'dogeparty');
});

test('broadcast counterparty: records a 120-character announcement in the API', async ({ party }) => {
    expect(LONG_BROADCAST_MESSAGE).toHaveLength(120);
    // Counterparty feeds need increasing timestamps per address, so this announcement is dated after the earlier one.
    await broadcastSuccess(party, 'counterparty', LONG_BROADCAST_MESSAGE, '2026-01-03T03:04');
});

test('dividend counterparty: creates holder state through issuance and send forms', async ({ party }) => {
    await issueHolderState(party, 'counterparty');
});

test('dividend dogeparty: creates holder state through issuance and send forms', async ({ party }) => {
    await issueHolderState(party, 'dogeparty');
});

test('dividend counterparty: refuses missing, malformed and over-balance fields', async ({ party }) => {
    await dividendRefusal(party, 'counterparty');
});

test('dividend counterparty: pays the holder and the API shows every field', async ({ party }) => {
    await dividendSuccess(party, 'counterparty');
});

test('dividend dogeparty: refuses missing, malformed and over-balance fields', async ({ party }) => {
    await dividendRefusal(party, 'dogeparty');
});

test('dividend dogeparty: pays the holder and the API shows every field', async ({ party }) => {
    await dividendSuccess(party, 'dogeparty');
});

// PW-070: the dividend confirm screen names the holder token (Holders of row).
test('dividend counterparty: confirm screen names the holder token (PW-FIX-DIVIDEND-CONFIRM)', async ({ party }) => {
    await dividendConfirmNamesHolder(party, 'counterparty');
});

test('dividend dogeparty: confirm screen names the holder token (PW-FIX-DIVIDEND-CONFIRM)', async ({ party }) => {
    await dividendConfirmNamesHolder(party, 'dogeparty');
});

test('dividend counterparty: pays the largest per-unit amount the form offers', async ({ party }) => {
    await dividendLargestAmount(party, 'counterparty');
});

test('send counterparty: refuses incomplete, malformed and over-balance multi-send rows', async ({ party }) => {
    await sendRefusal(party, 'counterparty');
});

test('send counterparty: sends two recipients and the API shows both legs', async ({ party }) => {
    await sendSuccess(party, 'counterparty');
});

test('send dogeparty: refuses incomplete, malformed and over-balance multi-send rows', async ({ party }) => {
    await sendRefusal(party, 'dogeparty');
});

test('send dogeparty: sends two recipients and the API shows both legs', async ({ party }) => {
    await sendSuccess(party, 'dogeparty');
});

test('sweep counterparty: refuses missing, malformed and empty-category fields', async ({ party }) => {
    await sweepRefusal(party, 'counterparty');
});

test('sweep counterparty: moves balances and ownership and the API shows every field', async ({ party }) => {
    await sweepSuccess(party, 'counterparty');
});

test('sweep dogeparty: refuses missing, malformed and empty-category fields', async ({ party }) => {
    await sweepRefusal(party, 'dogeparty');
});

test('sweep dogeparty: moves balances and ownership and the API shows every field', async ({ party }) => {
    await sweepSuccess(party, 'dogeparty');
});
