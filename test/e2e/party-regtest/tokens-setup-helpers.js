// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import fs from 'node:fs';
import { test, expect, chain, ui } from './fixture.js';

const CHAIN_NAME = Object.freeze({ bitcoin: 'Bitcoin', dogecoin: 'Dogecoin' });
const INVALID_OWNER = Object.freeze({
    counterparty: 'not-a-bitcoin-address',
    dogeparty: 'not-a-dogecoin-address',
});

export const setupState = {
    counterparty: {},
    dogeparty: {},
};

const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const amountUnits = (amount, divisible) => Math.round(Number(amount) * (divisible ? 1e8 : 1));

function actionButton(page, name) {
    return page.getByRole('main').getByText(name, { exact: true }).first();
}

async function leaveResult(page) {
    const done = page.getByRole('main').getByRole('button', { name: 'Done', exact: true });
    if (await done.isVisible().catch(() => false)) await done.click();
}

export async function openAction(party, action, visibleField) {
    const { page } = party;
    if (visibleField && await visibleField(page).isVisible().catch(() => false)) return;
    await leaveResult(page);
    if (action === 'Issue token') {
        // All actions omits Issue token (NEW-ISSUE-MENU), so open it from the menu's Create a token row.
        await ui.openMenuItem(page, 'Create a token');
        return;
    }
    await ui.openMenuItem(page, 'All actions');
    await expect(actionButton(page, action)).toBeVisible({ timeout: 60_000 });
    await actionButton(page, action).click();
}

export async function openActionAs(party, action, key, visibleField) {
    await party.useChain(key);
    await openAction(party, action, visibleField);
    const protocol = party.protocols[key];
    await ui.chooseNetwork(party.page, protocol.coin);
    await ui.chooseFrom(party.page, protocol.address);
}

export async function chooseToken(page, protocol, asset, label = 'Token') {
    const picker = page.getByRole('main').getByRole('button', {
        name: new RegExp(`^${escapeRegExp(label)}:`),
    }).first();
    await expect(picker).toBeVisible({ timeout: 60_000 });
    if (new RegExp(`^${escapeRegExp(label)}: ${escapeRegExp(asset)} on `).test(
        (await picker.getAttribute('aria-label')) || '',
    )) return;
    await picker.click();
    await page.getByRole('button', {
        name: new RegExp(`^Select ${escapeRegExp(asset)} on ${CHAIN_NAME[protocol.coin]}`),
    }).first().click();
    await expect(picker).toHaveAttribute(
        'aria-label',
        new RegExp(`^${escapeRegExp(label)}: ${escapeRegExp(asset)} on `),
        { timeout: 30_000 },
    );
}

async function chooseTokenType(page, type) {
    const trigger = page.getByRole('button', { name: /^Token type:/ });
    await trigger.click();
    await page.getByRole('option', { name: new RegExp(`^${escapeRegExp(type)} \\(`) }).click();
}

async function openSection(page, id) {
    const section = page.locator(`[data-form-section="${id}"]`);
    const toggle = section.locator(':scope > button[data-form-section-toggle]');
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    return section;
}

export function numericAssetName() {
    const seed = chain.randomAssetName('');
    let suffix = 0n;
    for (const character of seed) suffix = suffix * 26n + BigInt(character.charCodeAt(0) - 64);
    return `A${(26n ** 12n + suffix + 1n).toString()}`;
}

export async function fillIssueForm(party, key, {
    type = 'Named',
    ticker,
    parent = null,
    quantity,
    divisible,
    description,
}) {
    const { page } = party;
    const protocol = party.protocols[key];
    await openActionAs(party, 'Issue token', key, (p) => p.getByLabel('Ticker', { exact: true }));
    await chooseTokenType(page, type);
    if (parent) await chooseToken(page, protocol, parent, 'Parent token');
    const tickerLabel = parent ? 'Subtoken name' : 'Ticker';
    const issued = parent ? `${parent}.${ticker}` : ticker;
    // The form checks whether the new name is free; a 404 for the not-yet-issued name means free and the form says so.
    party.tolerate('PW-NAME-LOOKUP-404', 'the Issue form looks up the new asset name and a 404 means the name is free',
        (c) => /status of 404\b/.test(c.text) && c.url.includes(`/v2/assets/${encodeURIComponent(issued)}`));
    await page.getByLabel(tickerLabel, { exact: true }).fill(ticker);
    const divisibleSwitch = page.getByRole('switch', { name: /^Divisible/ });
    if ((await divisibleSwitch.isChecked()) !== divisible) await divisibleSwitch.click();
    const quantitySection = await openSection(page, 'initialMint');
    await quantitySection.getByRole('textbox', { name: /^Quantity/ }).fill(quantity);
    const descriptionSection = await openSection(page, 'description');
    await descriptionSection.getByLabel('Token description', { exact: true }).fill(description);
}

export async function submitCaptured(party, coin, buttonName, {
    typedLabel = null,
    typedValue = null,
} = {}) {
    const { page } = party;
    const mark = party.log.broadcasts.length;
    await page.getByRole('main').getByRole('button', { name: buttonName, exact: true }).last().click();
    await expect(page.getByTestId('confirm-modal')).toBeVisible({ timeout: 120_000 });
    if (typedLabel) await page.getByTestId('confirm-modal').getByLabel(typedLabel, { exact: true }).fill(typedValue);
    const confirmText = await ui.approveConfirm(page);
    await expect.poll(
        () => party.log.broadcasts.slice(mark).find((entry) => entry.coin === coin && entry.txid)?.txid ?? null,
        { message: `no ${coin} broadcast was captured after approval`, timeout: 120_000 },
    ).not.toBeNull();
    const hit = party.log.broadcasts.slice(mark).find((entry) => entry.coin === coin && entry.txid);
    return { txid: hit.txid, confirmText };
}

export async function submitFor(party, key, buttonName, typed = null) {
    const coin = party.protocols[key].coin;
    const sent = typed
        ? await submitCaptured(party, coin, buttonName, typed)
        : await party.submitAndApprove(buttonName, coin);
    // One line per broadcast, kept as the run's txid record.
    const file = process.env.PW_TXID_LOG || `${process.env.PW_REGTEST_SCRATCH}/txids.jsonl`;
    fs.appendFileSync(file, `${JSON.stringify({ test: test.info().title, chain: key, action: buttonName, txid: sent.txid })}\n`);
    return sent;
}

async function minedTransaction(key, txid) {
    const read = key === 'counterparty' ? chain.btcTx : chain.dogeTx;
    const tx = await chain.poll(async () => {
        const candidate = await read(txid);
        return candidate && candidate.confirmations >= 1 ? candidate : null;
    });
    expect(tx, `${key} transaction ${txid} was not mined`).toBeTruthy();
}

async function dogepartyRows(method, txid) {
    return chain.xdp(method, {
        filters: [{ field: 'tx_hash', op: '==', value: txid }],
        filterop: 'AND',
    });
}

export async function issuanceRecord(key, txid) {
    await minedTransaction(key, txid);
    if (key === 'counterparty') {
        const tx = await chain.cpTx(txid);
        expect(tx?.valid, `Counterparty marks ${txid} invalid`).toBe(true);
        expect(tx?.transaction_type, `Counterparty message type for ${txid}`).toBe('issuance');
        const message = tx.unpacked_data?.message_data ?? {};
        return {
            type: tx.transaction_type,
            // A subtoken's chain asset is its numeric id; the PARENT.CHILD name is the issuance event's asset_longname.
            asset: tx.events?.find((e) => e.event === 'ASSET_ISSUANCE')?.params?.asset_longname || message.asset,
            quantity: Number(message.quantity),
            divisible: Boolean(message.divisible),
            description: String(message.description ?? ''),
            lock: Boolean(message.lock),
            reset: Boolean(message.reset),
            destination: message.transfer_destination || (tx.events?.some((e) => e.params?.transfer === true) ? tx.destination : null),
            status: 'valid',
        };
    }
    const rows = await dogepartyRows('get_issuances', txid);
    expect(rows, `Dogeparty did not index issuance ${txid}`).toHaveLength(1);
    const row = rows[0];
    return {
        type: 'issuance',
        asset: row.asset_longname || row.asset,
        quantity: Number(row.quantity),
        divisible: Boolean(row.divisible),
        description: String(row.description ?? ''),
        lock: Boolean(row.locked),
        // Dogeparty records a reset as a destruction tagged reset in the same transaction, not as an issuance column.
        reset: Boolean(row.reset) || (await dogepartyRows('get_destructions', txid)).some((d) => d.tag === 'reset' && d.status === 'valid'),
        destination: row.transfer ? chain.dogeCoreForm(row.issuer) : null,
        status: row.status,
    };
}

export async function destructionRecord(key, txid) {
    await minedTransaction(key, txid);
    if (key === 'counterparty') {
        const tx = await chain.cpTx(txid);
        expect(tx?.valid, `Counterparty marks ${txid} invalid`).toBe(true);
        expect(tx?.transaction_type, `Counterparty message type for ${txid}`).toBe('destroy');
        const message = tx.unpacked_data?.message_data ?? {};
        return {
            type: tx.transaction_type,
            asset: message.asset,
            quantity: Number(message.quantity),
            // Counterparty returns the destroy tag as hex of its UTF-8 text.
            tag: Buffer.from(String(message.tag ?? ''), 'hex').toString('utf8'),
            status: 'valid',
        };
    }
    const rows = await dogepartyRows('get_destructions', txid);
    expect(rows, `Dogeparty did not index destruction ${txid}`).toHaveLength(1);
    const row = rows[0];
    return {
        type: 'destroy',
        asset: row.asset,
        quantity: Number(row.quantity),
        tag: String(row.tag ?? ''),
        status: row.status,
    };
}

export async function protocolBalance(key, address, asset) {
    if (key === 'counterparty' && asset.includes('.')) {
        // Balances are keyed by the numeric asset id; the subtoken long name sits in asset_info.
        const rows = await chain.cp(`/v2/addresses/${address}/balances?limit=1000`);
        return rows
            .filter((r) => (r.asset_longname === asset || r.asset_info?.asset_longname === asset) && !r.utxo)
            .reduce((sum, r) => sum + Number(r.quantity), 0);
    }
    if (key === 'dogeparty' && asset.includes('.')) {
        // Dogeparty keys balances by the numeric asset id; resolve it from the issuance by long name.
        const issued = await chain.xdp('get_issuances', {
            filters: [{ field: 'asset_longname', op: '==', value: asset }],
        });
        const numeric = issued[0]?.asset;
        return numeric ? chain.xdpBalance(address, numeric) : 0;
    }
    return key === 'counterparty'
        ? chain.cpBalance(address, asset)
        : chain.xdpBalance(address, asset);
}

export async function assertIssuance(party, key, txid, expected) {
    const protocol = party.protocols[key];
    await protocol.mineAndSync();
    const record = await issuanceRecord(key, txid);
    expect(record).toEqual({
        type: 'issuance',
        asset: expected.asset,
        quantity: amountUnits(expected.quantity, expected.divisible),
        divisible: expected.divisible,
        description: expected.description ?? '',
        lock: expected.lock ?? false,
        reset: expected.reset ?? false,
        destination: expected.destination ?? null,
        status: 'valid',
    });
    return record;
}

export async function createAsset(party, key, details) {
    await party.useChain(key);
    const protocol = party.protocols[key];
    const asset = details.parent ? `${details.parent}.${details.ticker}` : details.ticker;
    const before = await protocolBalance(key, protocol.address, asset);
    await fillIssueForm(party, key, details);
    const sent = await submitFor(party, key, 'Issue Token');
    expect(sent.confirmText).toContain(asset);
    await assertIssuance(party, key, sent.txid, { ...details, asset });
    const after = await protocolBalance(key, protocol.address, asset);
    expect(after - before, `${asset} balance delta after issuance`).toBe(
        amountUnits(details.quantity, details.divisible),
    );
    return { ...details, asset, txid: sent.txid, balance: after };
}

export async function prepareOwnedAction(party, key, action, asset, visibleField) {
    await party.useChain(key);
    if (action === 'Reset supply') await openAction(party, action, visibleField);
    else await openActionAs(party, action, key, visibleField);
    await chooseToken(party.page, party.protocols[key], asset);
}

export function invalidOwnerMessage(key) {
    return `This isn't a valid ${key === 'counterparty' ? 'Bitcoin' : 'Dogecoin'} address. Check it for typos.`;
}

export function invalidOwner(key) {
    return INVALID_OWNER[key];
}

export async function assertNoConfirm(page) {
    await expect(page.getByTestId('confirm-modal')).toHaveCount(0);
}

export { amountUnits };
