// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { appendFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect, ui, chain } from '../../party-regtest/fixture.js';
import {
    addWallet, openWalletPicker, switchToWallet,
} from '../../fixtures/wallet.js';

// The Cmd/Ctrl+K shortcut does not open the wallet menu in this headless run, so the header menu button opens it.
async function openPaletteCommand(page, title) {
    const dialog = page.getByRole('dialog', { name: 'Wallet menu' });
    if (!(await dialog.isVisible())) await page.getByRole('button', { name: 'Open menu' }).first().click();
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await dialog.getByRole('combobox', { name: 'Search commands' }).fill(title);
    const row = dialog.getByRole('option', { name: new RegExp('^' + title + '\\b', 'i') }).first();
    await expect(row, 'no wallet menu row matching ' + title).toBeVisible({ timeout: 15_000 });
    await row.click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
}

test.describe.configure({ mode: 'serial' });

// Records every broadcast a test made: one JSON line of title, coin and txid per broadcast.
let seenBroadcasts = 0;
test.afterEach(async ({ party }, testInfo) => {
    const rows = party.log.broadcasts.slice(seenBroadcasts);
    seenBroadcasts = party.log.broadcasts.length;
    for (const b of rows) {
        if (!b.txid) continue;
        appendFileSync(path.join(process.env.PW_REGTEST_SCRATCH || path.join(os.tmpdir(), 'party-regtest'), 'txids.jsonl'),
            JSON.stringify({ test: testInfo.title, status: testInfo.status, coin: b.coin, txid: b.txid }) + '\n');
    }
});
test.setTimeout(1_800_000);

const ISSUE_QUANTITY = '100';
const GIVE_AMOUNT = '2.5';
const ESCROW_AMOUNT = '20';
const PRICE = { counterparty: '2', dogeparty: '2000' };
const state = {
    counterparty: {},
    dogeparty: {},
    ownerWallet: null,
    buyerWallet: null,
};

// A field description carries its icon and a Form errors suffix around the message.
const described = (text) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
// Prints a known-bug test's failure and keeps a screenshot, so test.fail entries stay evidenced.
async function withEvidence(id, key, party, fn) {
    try { await fn(); } catch (err) {
        const testInfo = test.info();
        const shot = testInfo.outputPath('evidence-' + id + '-' + key + '.png');
        await party.page.screenshot({ path: shot }).catch(() => {});
        console.log('[bug-evidence] ' + id + ' ' + key + ' ' + shot + ' :: ' + String(err.message).replace(/\u001b\[[0-9;]*m/g, '').split('\n').filter(Boolean).slice(0, 8).join(' | '));
        throw err;
    }
}
const units = (amount) => Math.round(Number(amount) * 1e8);
const rowsOf = (value) => Array.isArray(value) ? value : value?.result || value?.data || [];
const protocolAddress = (key, address) => (
    key === 'dogeparty' ? chain.dogepartyAlias(address) : address
);
const tokenBalance = (key, address, asset) => (
    key === 'counterparty' ? chain.cpBalance(address, asset) : chain.xdpBalance(address, asset)
);
const nativeBalance = (key, address) => (
    key === 'counterparty' ? chain.btcSats(address) : chain.dogeKoinu(address)
);

// List an address's confirmed outputs as { txid, vout, value } in base units, from the index the wallet reads.
const sellerOutputs = async (key, address) => {
    if (key === 'counterparty') {
        const r = await chain.btc('scantxoutset', ['start', [`addr(${address})`]]);
        return r.unspents.map((u) => ({ txid: u.txid, vout: u.vout, value: Math.round(u.amount * 1e8) }));
    }
    const rows = await chain.xdp('get_unspent_txouts', { address: chain.dogepartyAlias(address), unconfirmed: false });
    return rows.map((u) => ({ txid: u.txid, vout: u.vout, value: Number(u.value) }));
};

// A lazily set up chain imports its key into the active wallet, so the owner wallet must be active first.
async function useChainInOwnerWallet(party, key) {
    await useOwnerWallet(party.page);
    await party.useChain(key);
}

async function refreshWallet(page) {
    await ui.gotoSection(page, 'Home');
    await page.evaluate(() => localStorage.setItem('xc:balanceCache:staleAt', String(Date.now())));
    await page.reload();
    await ui.unlockIfLocked(page, { waitMs: 120_000 });
}

async function rememberOwnerWallet(page) {
    if (state.ownerWallet) return state.ownerWallet;
    await openWalletPicker(page);
    const active = page.getByRole('main').locator('button[aria-current="true"]').first();
    await expect(active).toBeVisible();
    // The first line can be the avatar initials, so take the longest line as the wallet name.
    state.ownerWallet = (await active.innerText()).split('\n').map((l) => l.trim()).sort((a, b) => b.length - a.length)[0];
    await ui.gotoSection(page, 'Home');
    return state.ownerWallet;
}

async function useOwnerWallet(page) {
    const name = await rememberOwnerWallet(page);
    if (state.buyerWallet) await switchToWallet(page, name);
}

async function assertIssue(key, txid, { asset, address, description }) {
    if (key === 'counterparty') {
        const tx = await chain.poll(async () => {
            const found = await chain.cpTx(txid);
            return found?.confirmed ? found : null;
        });
        expect(tx?.valid, `Counterparty marks ISSUE ${txid} invalid`).toBe(true);
        const message = tx?.unpacked_data?.message_data || {};
        expect({
            type: tx?.transaction_type,
            asset: message.asset,
            quantity: Number(message.quantity),
            divisible: Boolean(message.divisible),
            description: message.description,
            source: tx?.source,
        }).toEqual({
            type: 'issuance', asset, quantity: units(ISSUE_QUANTITY), divisible: true,
            description, source: address,
        });
    } else {
        const row = await chain.poll(async () => {
            const found = await chain.xdp('get_issuances', {
                filters: [{ field: 'tx_hash', op: '==', value: txid }],
            });
            return rowsOf(found)[0] || null;
        });
        expect({
            type: 'issuance', asset: row.asset, quantity: Number(row.quantity),
            divisible: Boolean(row.divisible), description: row.description, issuer: row.issuer,
        }).toEqual({
            type: 'issuance', asset, quantity: units(ISSUE_QUANTITY), divisible: true,
            description, issuer: protocolAddress(key, address),
        });
        expect((await chain.dogeTx(txid))?.confirmations).toBeGreaterThanOrEqual(1);
    }
    expect(await tokenBalance(key, address, asset)).toBe(units(ISSUE_QUANTITY));
}

async function issueAsset(party, key) {
    await useChainInOwnerWallet(party, key);
    party.tolerate('PW-TICKER-LOOKUP', 'the Create a token form looks up a ticker that is not issued yet (HTTP 404 means free)',
        (c) => /status of 404\b/.test(c.text) && c.url.includes('/v2/assets/'));
    const p = party.protocols[key];
    const { page } = party;
    await useOwnerWallet(page);
    if (key === 'dogeparty' && !state[key].ownerFunded) {
        await chain.fundDogecoinSide(p.address, { dogeEach: 1000, dogeCount: 1, xdp: 5 });
        state[key].ownerFunded = true;
        await refreshWallet(page);
    }
    const asset = chain.randomAssetName();
    const description = `${asset} dispenser fixture`;
    await openPaletteCommand(page, 'Create a token');
    await ui.chooseNetwork(page, p.coin);
    await ui.chooseFrom(page, p.address);
    const main = page.getByRole('main');
    await main.getByLabel('Ticker', { exact: true }).fill(asset);
    await main.getByRole('button', { name: /^Quantity\b/ }).click();
    await main.getByRole('textbox', { name: /^Quantity\b/ }).fill(ISSUE_QUANTITY);
    await main.getByRole('button', { name: /^Description\b/ }).click();
    await main.getByRole('textbox', { name: 'Token description' }).fill(description);
    const sent = await party.submitAndApprove('Issue Token', p.coin);
    expect(sent.confirmText).toContain(asset);
    expect(sent.confirmText).toContain(ISSUE_QUANTITY);
    await p.mineAndSync();
    await assertIssue(key, sent.txid, { asset, address: p.address, description });
    await refreshWallet(page);
    return { asset, description, issueTxid: sent.txid };
}

async function readDispenser(key, { txid, asset, address }) {
    if (key === 'counterparty') {
        const found = txid
            ? await chain.cp(`/v2/dispensers/${txid}?verbose=true`).catch(() => null)
            : null;
        const direct = rowsOf(found)[0] || (found && !Array.isArray(found) ? found : null);
        if (direct?.asset === asset) return direct;
        const rows = await chain.cp(`/v2/addresses/${address}/dispensers/${asset}?verbose=true`);
        return rowsOf(rows).find((row) => !txid || row.tx_hash === txid) || null;
    }
    const rows = await chain.xdp('get_dispensers', {
        filters: [
            { field: 'source', op: '==', value: protocolAddress(key, address) },
            { field: 'asset', op: '==', value: asset },
        ],
        filterop: 'AND',
    });
    return rowsOf(rows).find((row) => !txid || row.tx_hash === txid) || null;
}

async function assertDispenserOpen(key, txid, record) {
    const pAddress = protocolAddress(key, record.address);
    if (key === 'counterparty') {
        const tx = await chain.poll(async () => {
            const found = await chain.cpTx(txid);
            return found?.confirmed ? found : null;
        });
        expect(tx?.valid).toBe(true);
        const message = tx?.unpacked_data?.message_data || {};
        expect({
            type: tx?.transaction_type,
            asset: message.asset,
            give: Number(message.give_quantity),
            escrow: Number(message.escrow_quantity),
            price: Number(message.mainchainrate),
            source: tx?.source,
        }).toEqual({
            type: 'dispenser', asset: record.asset, give: units(GIVE_AMOUNT),
            escrow: units(ESCROW_AMOUNT), price: units(PRICE[key]),
            source: record.address,
        });
    } else {
        expect((await chain.dogeTx(txid))?.confirmations).toBeGreaterThanOrEqual(1);
    }
    const row = await chain.poll(async () => readDispenser(key, {
        txid, asset: record.asset, address: record.address,
    }));
    expect(row, `no ${key} dispenser row for ${txid}`).toBeTruthy();
    expect({
        type: 'dispenser', asset: row.asset,
        give: Number(row.give_quantity), escrow: Number(row.escrow_quantity),
        price: Number(row.mainchainrate ?? row.satoshirate), status: Number(row.status),
        source: row.source, openAddress: row.open_address || row.source,
    }).toEqual({
        type: 'dispenser', asset: record.asset, give: units(GIVE_AMOUNT),
        escrow: units(ESCROW_AMOUNT), price: units(PRICE[key]), status: 0,
        source: pAddress, openAddress: pAddress,
    });
    expect(await tokenBalance(key, record.address, record.asset))
        .toBe(units(ISSUE_QUANTITY) - units(ESCROW_AMOUNT));
    return { ...record, txid, index: String(row.tx_index), row };
}

// Opens Create dispenser signing from the file's key in the Full input style.
async function openCreateForm(page, p) {
    await openPaletteCommand(page, 'Create dispenser');
    const main = page.getByRole('main');
    if (!(await main.getByRole('textbox', { name: 'From address' }).isVisible())) {
        await main.getByRole('button', { name: /^From\b/ }).click();
    }
    await ui.chooseFrom(page, p.address);
    const full = page.getByRole('radio', { name: 'Full', exact: true });
    if (!(await full.isChecked())) await full.click();
    return main;
}

async function openDispenser(party, key) {
    const p = party.protocols[key];
    const { page } = party;
    const issued = await issueAsset(party, key);
    const main = await openCreateForm(page, p);
    await ui.chooseAsset(page, { coin: p.coin, asset: issued.asset, label: /^Token: / });
    await main.getByRole('textbox', { name: /^Give amount per fill/ }).fill(GIVE_AMOUNT);
    await main.getByRole('textbox', { name: /^Escrow amount/ }).fill(ESCROW_AMOUNT);
    await main.getByRole('textbox', { name: /^Trigger price/ }).fill(PRICE[key]);
    const sent = await party.submitAndApprove('Create Dispenser', p.coin);
    expect(sent.confirmText).toContain(issued.asset);
    expect(sent.confirmText).toContain(ESCROW_AMOUNT);
    await p.mineAndSync();
    return assertDispenserOpen(key, sent.txid, {
        ...issued, address: p.address, price: PRICE[key],
    });
}

async function openOwnedDetail(page, record) {
    await openPaletteCommand(page, 'Dispensers');
    const mine = page.getByRole('radiogroup', { name: 'Dispenser views' })
        .getByRole('radio', { name: 'My Dispensers', exact: true });
    if (!(await mine.isChecked())) await mine.click();
    await page.getByRole('button', {
        name: `Open ${record.asset} dispenser #${record.index}`,
    }).click();
    await expect(page.getByText(`Dispenser #${record.index}`, { exact: true }).first())
        .toBeVisible({ timeout: 60_000 });
}

async function dispenserRefusal({ party }, key) {
    await useChainInOwnerWallet(party, key);
    const p = party.protocols[key];
    const { page } = party;
    await useOwnerWallet(page);
    const main = await openCreateForm(page, p);
    await main.getByRole('button', { name: 'Create Dispenser', exact: true }).click();
    await expect(main.getByText('Token ticker is required.', { exact: true }).first()).toBeVisible();
    await expect(page.getByTestId('confirm-modal')).toHaveCount(0);

    await ui.chooseAsset(page, { coin: p.coin, asset: p.token, label: /^Token: / });
    const balance = await tokenBalance(key, p.address, p.token) / 1e8;
    await main.getByRole('textbox', { name: /^Give amount per fill/ }).fill('0');
    await main.getByRole('textbox', { name: /^Escrow amount/ }).fill('999999');
    await main.getByRole('textbox', { name: /^Trigger price/ }).fill('0');
    await main.getByRole('button', { name: 'Create Dispenser', exact: true }).click();
    await expect(page.locator('#dispenser-give')).toHaveAccessibleDescription(
        described('Per-fill give amount must be a positive number.'),
    );
    await expect(page.locator('#dispenser-trigger-price')).toHaveAccessibleDescription(
        described('Trigger price must be a positive number.'),
    );
    await expect(page.getByTestId('confirm-modal')).toHaveCount(0);

}

// The escrow field names an over-balance amount before anything is composed (DispenserForm escrowExceedsBalance).
async function escrowOverBalance({ party }, key) {
    await useChainInOwnerWallet(party, key);
    const p = party.protocols[key];
    const { page } = party;
    await useOwnerWallet(page);
    const main = await openCreateForm(page, p);
    await ui.chooseAsset(page, { coin: p.coin, asset: p.token, label: /^Token: / });
    const balance = await tokenBalance(key, p.address, p.token) / 1e8;
    await main.getByRole('textbox', { name: /^Give amount per fill/ }).fill('1');
    await main.getByRole('textbox', { name: /^Escrow amount/ }).fill(String(balance + 2));
    await main.getByRole('textbox', { name: /^Trigger price/ }).fill('1');
    await main.getByRole('button', { name: 'Create Dispenser', exact: true }).click();
    await expect(page.locator('#dispenser-escrow')).toHaveAccessibleDescription(
        described(`This address holds only ${balance.toLocaleString('en-US')} ${p.token}. Enter an escrow amount at or below that balance.`),
    );
    await expect(page.getByTestId('confirm-modal')).toHaveCount(0);
}

// The confirm screen restates every term the user entered, in the units the user typed.
async function confirmShowsTerms({ party }, key) {
    await useChainInOwnerWallet(party, key);
    const p = party.protocols[key];
    const { page } = party;
    await useOwnerWallet(page);
    const main = await openCreateForm(page, p);
    await ui.chooseAsset(page, { coin: p.coin, asset: p.token, label: /^Token: / });
    await main.getByRole('textbox', { name: /^Give amount per fill/ }).fill('0.5');
    await main.getByRole('textbox', { name: /^Escrow amount/ }).fill('1');
    await main.getByRole('textbox', { name: /^Trigger price/ }).fill(PRICE[key]);
    await main.getByRole('button', { name: 'Create Dispenser', exact: true }).click();
    const modal = page.getByTestId('confirm-modal');
    try {
        await expect(modal).toBeVisible({ timeout: 120_000 });
        await expect(page.getByTestId('confirm-checking')).toHaveCount(0, { timeout: 120_000 });
        const text = (await modal.innerText()).replace(/\s+/g, ' ');
        expect(text).toContain('0.5');
        expect(text).toContain('Price ' + Number(PRICE[key]).toLocaleString('en-US') + ' ' + p.native);
        expect(text).toContain('Escrow quantity 1 ');
    } finally {
        await page.keyboard.press('Escape');
    }
}

async function dispenserSuccess({ party }, key) {
    state[key].close = await openDispenser(party, key);
}

async function closeSuccess({ party }, key) {
    await useChainInOwnerWallet(party, key);
    const p = party.protocols[key];
    const { page } = party;
    await useOwnerWallet(page);
    const record = state[key].close;
    expect(record, `the ${key} open test did not leave a dispenser to close`).toBeTruthy();
    await openOwnedDetail(page, record);
    await page.getByRole('button', { name: /^Close\b/ }).click();
    const sent = await party.submitAndApprove('Close Dispenser', p.coin);
    expect(sent.confirmText).toContain(record.asset);
    // PW-NEW-DISPENSER-CONFIRM: a close confirm reads 'Open dispenser ... Escrow quantity 0' and names no dispenser index.
    await p.mineAndSync();

    if (key === 'counterparty') {
        const tx = await chain.poll(async () => {
            const found = await chain.cpTx(sent.txid);
            return found?.confirmed ? found : null;
        });
        const message = tx?.unpacked_data?.message_data || {};
        expect({
            type: tx?.transaction_type, asset: message.asset,
            give: Number(message.give_quantity), escrow: Number(message.escrow_quantity),
            price: Number(message.mainchainrate),
        }).toEqual({ type: 'dispenser', asset: record.asset, give: 0, escrow: 0, price: 0 });
    } else {
        expect((await chain.dogeTx(sent.txid))?.confirmations).toBeGreaterThanOrEqual(1);
    }
    // A close first reads status 11 (closing) and reads 10 (closed) after a few more blocks.
    const closing = await chain.poll(async () => {
        const row = await readDispenser(key, record);
        return [10, 11].includes(Number(row?.status)) ? row : null;
    }, { timeoutMs: 240_000 });
    expect(closing, `the ${key} API shows no close status for dispenser ${record.index}`).toBeTruthy();
    if (closing.last_status_tx_hash) expect(closing.last_status_tx_hash).toBe(sent.txid);
    // Dogeparty holds a close at status 11 for 60 blocks (dispenser_close_delay) before status 10.
    if (key === 'dogeparty') expect(Number(closing.status)).toBe(11);
    let closed = Number(closing.status) === 10 ? closing : null;
    for (let blocks = 0; !closed && blocks < 70; blocks += 1) {
        await p.mineAndSync();
        const row = await readDispenser(key, record);
        if (Number(row?.status) === 10) closed = row;
    }
    if (!closed) {
        const now = await readDispenser(key, record);
        const closeTx = key === 'counterparty' ? await chain.cpTx(sent.txid).catch(() => null) : null;
        console.log('[dispenser-close-evidence] row ' + JSON.stringify(now) + ' closeTx ' + JSON.stringify({ confirmed: closeTx?.confirmed, valid: closeTx?.valid, data: closeTx?.unpacked_data }));
    }
    expect(closed, `the ${key} API did not mark dispenser ${record.index} closed`).toBeTruthy();
    if (closed.last_status_tx_hash) expect(closed.last_status_tx_hash).toBe(sent.txid);
    expect(await tokenBalance(key, record.address, record.asset)).toBe(units(ISSUE_QUANTITY));
}

async function buyerAddressFor(page, p) {
    await openPaletteCommand(page, 'Create a token');
    await ui.chooseNetwork(page, p.coin);
    return page.getByRole('main').getByRole('textbox', { name: 'From address' }).inputValue();
}

async function fundBuyerLow(key, address) {
    if (key === 'counterparty') {
        await chain.fundBitcoinSide(address, { btcEach: 1, btcCount: 1, xcp: 1 });
    } else {
        await chain.fundDogecoinSide(address, { dogeEach: 1000, dogeCount: 1, xdp: 0.1 });
    }
}

async function topUpBuyer(key, address) {
    if (key === 'counterparty') {
        await chain.fundBitcoinSide(address, { btcEach: 1, btcCount: 2, xcp: 1 });
    } else {
        await chain.fundDogecoinSide(address, { dogeEach: 1000, dogeCount: 2, xdp: 0.1 });
    }
}

async function openBuyDetail(page, record) {
    await openPaletteCommand(page, 'Browse dispensers');
    await page.getByRole('button', { name: 'Filter dispensers', exact: true }).click();
    const filters = page.getByRole('dialog', { name: 'Filter dispensers' });
    const search = filters.getByLabel('Search a token or seller address');
    await search.fill(record.asset);
    await search.press('Enter');
    await page.getByRole('button', { name: new RegExp(`^[\\d.,]+ ${record.asset} for `) }).first()
        .click({ timeout: 60_000 });
    await expect(page.getByRole('region', { name: 'Buy', exact: true })).toBeVisible({ timeout: 60_000 });
}

async function detailRefusal({ party }, key) {
    await useChainInOwnerWallet(party, key);
    const p = party.protocols[key];
    const { page } = party;
    await useOwnerWallet(page);
    const record = await openDispenser(party, key);
    const ownerWallet = await rememberOwnerWallet(page);
    if (!state.buyerWallet) {
        state.buyerWallet = `Buyer ${chain.randomAssetName('BY').slice(0, 8)}`;
        await addWallet(page, { name: state.buyerWallet });
    } else {
        await switchToWallet(page, state.buyerWallet);
    }
    const buyer = await buyerAddressFor(page, p);
    expect(buyer).not.toBe(record.address);
    await fundBuyerLow(key, buyer);
    await refreshWallet(page);
    await openBuyDetail(page, record);
    const form = page.getByRole('region', { name: 'Buy', exact: true });
    const fills = form.getByRole('textbox', { name: 'Dispenses', exact: true });
    await fills.fill('1.5');
    await form.getByRole('button', { name: 'Buy', exact: true }).click();
    await expect(form.getByRole('alert').filter({
        hasText: 'Enter a whole number of fills, at least 1.',
    }).first()).toBeVisible();
    await expect(page.getByTestId('confirm-modal')).toHaveCount(0);

    await fills.fill('1');
    const held = await nativeBalance(key, buyer) / 1e8;
    const refusal = `This buy pays ${Number(PRICE[key]).toLocaleString('en-US')} ${p.native}, but this address holds ${held.toLocaleString('en-US')} ${p.native}.`;
    await expect(form.getByRole('alert').filter({ hasText: refusal }).first())
        .toBeVisible({ timeout: 60_000 });
    await form.getByRole('button', { name: 'Buy', exact: true }).click();
    await expect(form.getByText(refusal, { exact: true }).first()).toBeVisible();
    await expect(page.getByTestId('confirm-modal')).toHaveCount(0);
    state[key].buy = { ...record, buyer, ownerWallet };
}

async function readDispense(key, { buyTxid, dispenserTxid, buyer }) {
    if (key === 'counterparty') {
        const paths = [
            `/v2/dispensers/${dispenserTxid}/dispenses?limit=1000`,
            `/v2/addresses/${buyer}/dispenses?limit=1000`,
            '/v2/dispenses?limit=1000',
        ];
        for (const path of paths) {
            const response = await chain.cp(path).catch(() => null);
            const row = rowsOf(response).find((item) => item.tx_hash === buyTxid);
            if (row) return row;
        }
        return null;
    }
    const response = await chain.xdp('get_dispenses', {
        filters: [{ field: 'tx_hash', op: '==', value: buyTxid }],
    });
    return rowsOf(response)[0] || null;
}

// Presses Buy again while the form says to wait for its access-list check, as a buyer would.
async function submitBuy(party, coin) {
    const { page } = party;
    const mark = party.log.broadcasts.length;
    const modal = page.getByTestId('confirm-modal');
    const buy = page.getByRole('main').getByRole('button', { name: 'Buy', exact: true }).last();
    const deadline = Date.now() + 90_000;
    for (;;) {
        await buy.click();
        if (await modal.waitFor({ state: 'visible', timeout: 6_000 }).then(() => true, () => false)) break;
        const waiting = await page.getByText('Wait for the access-list check to finish.').isVisible().catch(() => false);
        if (!waiting || Date.now() > deadline) break;
    }
    const confirmText = await ui.approveConfirm(page);
    await expect.poll(() => party.log.broadcasts.slice(mark).find((b) => b.coin === coin && b.txid)?.txid ?? null,
        { message: 'no ' + coin + ' broadcast was captured after approval', timeout: 120_000 }).not.toBeNull();
    return { txid: party.log.broadcasts.slice(mark).find((b) => b.coin === coin && b.txid).txid, confirmText };
}

async function buySuccess({ party }, key) {
    await party.useChain(key);
    const p = party.protocols[key];
    const { page } = party;
    const record = state[key].buy;
    expect(record, `the ${key} detail refusal did not leave a dispenser to buy`).toBeTruthy();
    await switchToWallet(page, state.buyerWallet);
    const buyerBefore = await tokenBalance(key, record.buyer, record.asset);
    await topUpBuyer(key, record.buyer);
    await refreshWallet(page);
    await openBuyDetail(page, record);
    const form = page.getByRole('region', { name: 'Buy', exact: true });
    await form.getByRole('textbox', { name: 'Dispenses', exact: true }).fill('1');
    await expect(form.getByRole('alert')).toHaveCount(0, { timeout: 60_000 });
    const sent = await submitBuy(party, p.coin);
    expect(sent.confirmText).toContain(record.address);
    // The two chains group digits differently (2.00000000 BTC, 2,000 DOGE), so compare the number.
    const shown = new RegExp('Price per fill ([\\d,]+(?:\\.\\d+)?) ' + p.native).exec(sent.confirmText);
    expect(shown, 'confirm shows a price per fill').toBeTruthy();
    expect(Number(shown[1].replace(/,/g, ''))).toBe(Number(PRICE[key]));
    expect(sent.confirmText).toContain(GIVE_AMOUNT);
    await p.mineAndSync();

    const tx = await chain.poll(async () => {
        const found = key === 'counterparty'
            ? await chain.btcTx(sent.txid) : await chain.dogeTx(sent.txid);
        return found?.confirmations >= 1 ? found : null;
    });
    expect(chain.outputsTo(tx, [record.address, protocolAddress(key, record.address)]))
        .toBe(units(PRICE[key]));
    const dispense = await chain.poll(async () => readDispense(key, {
        buyTxid: sent.txid, dispenserTxid: record.txid, buyer: record.buyer,
    }));
    expect(dispense, `the ${key} API recorded no dispense for ${sent.txid}`).toBeTruthy();
    expect({
        type: 'dispense', txid: dispense.tx_hash,
        dispenser: dispense.dispenser_tx_hash,
        source: dispense.source,
        destination: dispense.destination,
        asset: dispense.asset,
        quantity: Number(dispense.dispense_quantity ?? dispense.quantity),
        status: dispense.status || 'valid',
    }).toEqual({
        type: 'dispense', txid: sent.txid, dispenser: record.txid,
        source: protocolAddress(key, record.address),
        destination: protocolAddress(key, record.buyer), asset: record.asset,
        quantity: units(GIVE_AMOUNT), status: 'valid',
    });
    expect(await tokenBalance(key, record.buyer, record.asset))
        .toBe(buyerBefore + units(GIVE_AMOUNT));
    // Poll for the payment output itself; other seller transactions can confirm in the same block, so a balance delta is not exact.
    const pollStart = Date.now();
    const paid = await chain.poll(async () => {
        const rows = await sellerOutputs(key, record.address).catch(() => null);
        return rows?.find((u) => u.txid === sent.txid && u.value === units(PRICE[key])) || null;
    }, { timeoutMs: 120_000 });
    console.log(`[party-regtest] PW-SELLER-UTXO-LAG ${key} ${Date.now() - pollStart} ms (${paid ? 'credited' : 'not credited'})`);
    if (!paid) console.log(`[party-regtest] seller outputs ${JSON.stringify(await sellerOutputs(key, record.address).catch((err) => String(err)))}`);
    expect(paid, `the ${key} UTXO index never served the ${PRICE[key]} payment ${sent.txid} to the seller`).toBeTruthy();
    const live = await readDispenser(key, record);
    expect(Number(live.give_remaining)).toBe(units(ESCROW_AMOUNT) - units(GIVE_AMOUNT));
}

const run = (fn, key) => ({ party }) => fn({ party }, key);

test('dispenser counterparty: refuses missing malformed and over-balance fields without confirmation', run(dispenserRefusal, 'counterparty'));
// PW-NEW-DISPENSER-ESCROW-BALANCE: the escrow field shows no over-balance message; the server rejects the compose instead.
test('dispenser counterparty: names an over-balance escrow at the escrow field', async ({ party }) => {
    await withEvidence('ESCROW-BALANCE', 'counterparty', party, () => escrowOverBalance({ party }, 'counterparty'));
});
// PW-NEW-DISPENSER-CONFIRM: the confirm screen omits give per fill and price and shows the escrow in base units.
test('dispenser counterparty: confirm screen shows every entered term', async ({ party }) => {
    await withEvidence('CONFIRM', 'counterparty', party, () => confirmShowsTerms({ party }, 'counterparty'));
});
test('dispenser counterparty: opens a dispenser and the API shows every entered term', run(dispenserSuccess, 'counterparty'));
test('dispenser-detail counterparty: closes the open dispenser and the API shows it closed', run(closeSuccess, 'counterparty'));
test('dispenser-detail counterparty: refuses malformed fills and an over-balance buy without confirmation', run(detailRefusal, 'counterparty'));
test('dispenser-detail counterparty: buys from a second wallet and the API shows the dispense', run(buySuccess, 'counterparty'));

test('dispenser dogeparty: refuses missing malformed and over-balance fields without confirmation', run(dispenserRefusal, 'dogeparty'));
test('dispenser dogeparty: names an over-balance escrow at the escrow field', async ({ party }) => {
    await withEvidence('ESCROW-BALANCE', 'dogeparty', party, () => escrowOverBalance({ party }, 'dogeparty'));
});
test('dispenser dogeparty: confirm screen shows every entered term', async ({ party }) => {
    await withEvidence('CONFIRM', 'dogeparty', party, () => confirmShowsTerms({ party }, 'dogeparty'));
});
test('dispenser dogeparty: opens a dispenser and the API shows every entered term', run(dispenserSuccess, 'dogeparty'));
test('dispenser-detail dogeparty: closes the open dispenser and the API shows it closed', run(closeSuccess, 'dogeparty'));
test('dispenser-detail dogeparty: refuses malformed fills and an over-balance buy without confirmation', run(detailRefusal, 'dogeparty'));
test('dispenser-detail dogeparty: buys from a second wallet and the API shows the dispense', run(buySuccess, 'dogeparty'));
