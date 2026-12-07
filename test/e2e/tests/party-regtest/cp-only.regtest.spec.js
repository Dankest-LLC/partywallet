// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Counterparty-only form coverage. This file deliberately creates its own fair minter,
// mints its own asset, and carries one attached balance through attach, move, and detach.
// Every success assertion reads Counterparty or Bitcoin Core directly.
import { test, expect, ui, chain } from '../../party-regtest/fixture.js';

test.describe.configure({ mode: 'serial' });
test.use({ partyChains: ['counterparty'], partyFunding: { xcp: 8 } });

const UNITS = 100_000_000;
// Short on purpose: a longer text pushes the fairminter OP_RETURN past its limit and the server refuses the compose.
const DESCRIPTION = 'PW regtest fair';
const CP_ONLY_OPTIONS = [
    'Fairminter (FAIRMINTER)',
    'Fairmint (FAIRMINT)',
    'Attach (ATTACH)',
    'Move to UTXO (MOVETOUTXO)',
    'Detach (DETACH)',
];

const created = {
    asset: '',
    fairminterTxid: '',
    attachedOutpoint: '',
    movedOutpoint: '',
    moveDestination: '',
    detachOutpoint: '',
};

// Confirm screen text of the move and detach sends, checked by the PW-FIX-CONFIRM-DETAILS tests below.
const confirms = {};

// Print each success's txid and confirm text as run evidence.
function note(sent) {
    console.log('[cp-only] txid ' + sent.txid + ' | confirm: ' + sent.confirmText);
}

function rowsOf(value) {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.result)) return value.result;
    if (Array.isArray(value?.data)) return value.data;
    return [];
}

function field(row, ...names) {
    for (const name of names) {
        if (row?.[name] !== undefined && row?.[name] !== null) return row[name];
    }
    return undefined;
}

function actionPicker(page) {
    return page.getByRole('combobox', { name: 'Action', exact: true });
}

async function pickSelect(page, label, option) {
    const picker = page.getByRole('combobox', { name: label, exact: true });
    await expect(picker).toBeVisible({ timeout: 60_000 });
    await picker.click();
    const list = page.getByRole('listbox', { name: label, exact: true });
    const choice = option instanceof RegExp
        ? list.getByRole('option', { name: option })
        : list.getByRole('option', { name: option, exact: true });
    await choice.click();
}

async function openAdvanced(party, coin = 'bitcoin') {
    const { page } = party;
    const done = page.getByRole('main').getByRole('button', { name: 'Done', exact: true });
    if (await done.isVisible().catch(() => false)) await done.click();
    await ui.openMenuItem(page, 'Advanced action');
    await ui.chooseNetwork(page, coin);
    await ui.chooseFrom(page, party.protocols[coin === 'bitcoin' ? 'counterparty' : 'dogeparty'].address);
    await expect(actionPicker(page)).toBeVisible({ timeout: 60_000 });
}

async function chooseAction(page, name) {
    await pickSelect(page, 'Action', name);
}

async function fillFields(page, values) {
    for (const [label, value] of Object.entries(values)) {
        const input = page.getByLabel(label, { exact: true });
        await expect(input).toBeVisible({ timeout: 60_000 });
        await input.fill(value);
    }
}

async function expectNoConfirm(page) {
    await expect(page.getByTestId('confirm-modal')).toHaveCount(0);
    await expect(page.getByTestId('confirm-approve')).toHaveCount(0);
}

async function openFairMint(page) {
    const done = page.getByRole('main').getByRole('button', { name: 'Done', exact: true });
    if (await done.isVisible().catch(() => false)) await done.click();
    await ui.openMenuItem(page, 'All actions');
    await page.getByRole('button', { name: /^Fair mint\b/i }).click();
    await expect(page.getByRole('heading', { name: 'Fair Mint', exact: true })).toBeVisible();
}

async function cpMessage(txid, type) {
    const tx = await chain.poll(async () => {
        const value = await chain.cpTx(txid);
        return value?.confirmed && value?.block_index > 0 ? value : null;
    });
    expect(tx, `Counterparty did not index ${txid}`).toBeTruthy();
    expect(tx.valid, `Counterparty marks ${txid} invalid`).toBe(true);
    expect(String(tx.transaction_type).toLowerCase()).toBe(type);
    // Moves and detaches carry no unpacked message; their facts are in the first event's params.
    return tx.unpacked_data?.message_data ?? tx.events?.[0]?.params ?? {};
}

async function confirmedBitcoinTx(txid) {
    const tx = await chain.poll(async () => {
        const value = await chain.btcTx(txid);
        return value?.confirmations >= 1 ? value : null;
    });
    expect(tx, `Bitcoin did not mine ${txid}`).toBeTruthy();
    return tx;
}

async function utxoBalances(outpoint) {
    return rowsOf(await chain.cp(`/v2/utxos/${encodeURIComponent(outpoint)}/balances?verbose=true`)
        .catch(() => []));
}

async function findAssetOutpoint(txid, asset) {
    const tx = await confirmedBitcoinTx(txid);
    for (let vout = 0; vout < tx.vout.length; vout += 1) {
        const outpoint = `${txid}:${vout}`;
        const row = (await utxoBalances(outpoint)).find((candidate) => candidate.asset === asset);
        if (row) return { outpoint, row, tx };
    }
    return null;
}

test('advanced counterparty fairminter: refuses missing and malformed fields', async ({ party }) => {
    const { page } = party;
    await openAdvanced(party);
    await chooseAction(page, 'Fairminter (FAIRMINTER)');
    await fillFields(page, { LOT_PRICE: 'not-a-number' });
    await expect(page.getByRole('alert').filter({ hasText: 'TICK is required' })).toBeVisible();
    await expect(page.getByRole('alert').filter({
        hasText: 'LOT_PRICE must be a non-negative decimal with at most 8 places',
    })).toBeVisible();
    await page.getByRole('main').getByRole('button', { name: 'Sign Action', exact: true }).click();
    await expect(page.getByRole('main').getByRole('alert').filter({
        hasText: 'Fix the validation errors below before previewing.',
    })).toBeVisible();
    await expectNoConfirm(page);
});

test('advanced counterparty fairminter: creates a paid divisible minter and proves every field', async ({ party }) => {
    const { page } = party;
    const p = party.protocols.counterparty;
    created.asset = chain.randomAssetName('PW');
    const before = await chain.cpBalance(p.address, created.asset);

    await openAdvanced(party);
    await chooseAction(page, 'Fairminter (FAIRMINTER)');
    await fillFields(page, {
        TICK: created.asset,
        LOT_PRICE: '1',
        LOT_SIZE: '1',
        MAX_MINT_PER_TX: '2',
        HARD_CAP: '20',
        PREMINT_QUANTITY: '4',
        DIVISIBLE: '1',
        DESCRIPTION,
    });
    const sent = await party.submitAndApprove('Sign Action', 'bitcoin');
    note(sent);
    expect(sent.confirmText).toContain(`Create fair minter for ${created.asset}`);
    created.fairminterTxid = sent.txid;

    await chain.mineBtcAndSync();
    const message = await cpMessage(sent.txid, 'fairminter');
    expect(field(message, 'asset')).toBe(created.asset);
    expect(Number(field(message, 'price'))).toBe(UNITS);
    expect(Number(field(message, 'quantity_by_price', 'quantityByPrice'))).toBe(UNITS);
    expect(Number(field(message, 'max_mint_per_tx', 'maxMintPerTx'))).toBe(2 * UNITS);
    expect(Number(field(message, 'hard_cap', 'hardCap'))).toBe(20 * UNITS);
    expect(Number(field(message, 'premint_quantity', 'premintQuantity'))).toBe(4 * UNITS);
    expect(field(message, 'divisible')).toBe(true);
    expect(field(message, 'description')).toBe(DESCRIPTION);

    const minters = rowsOf(await chain.cp(
        `/v2/assets/${created.asset}/fairminters?status=open&verbose=true`,
    ));
    const minter = minters.find((row) => row.asset === created.asset && row.status === 'open');
    expect(minter, 'the new fair minter is not open').toBeTruthy();
    expect(Number(field(minter, 'price', 'lot_price'))).toBe(UNITS);
    expect(Number(field(minter, 'quantity_by_price', 'lot_size'))).toBe(UNITS);
    expect(field(minter, 'divisible')).toBe(true);
    expect(field(minter, 'description')).toBe(DESCRIPTION);
    expect(await chain.cpBalance(p.address, created.asset)).toBe(before + 4 * UNITS);
});

test('fair-mint counterparty: refuses a malformed paid quantity', async ({ party }) => {
    const { page } = party;
    await openFairMint(page);
    await pickSelect(page, 'Fair minter', new RegExp(`^${created.asset}:`));
    await page.getByLabel('Quantity', { exact: true }).fill('0');
    await page.getByRole('main').getByRole('button', { name: 'Fair Mint', exact: true }).click();
    await expect(page.getByRole('main').getByRole('alert').filter({
        hasText: 'Quantity must be a positive number with at most 8 decimal places.',
    })).toBeVisible();
    await expectNoConfirm(page);
});

test('fair-mint counterparty: mints the selected quantity and proves its balance delta', async ({ party }) => {
    const { page } = party;
    const p = party.protocols.counterparty;
    const beforeAsset = await chain.cpBalance(p.address, created.asset);
    const beforeXcp = await chain.cpBalance(p.address, 'XCP');

    await openFairMint(page);
    await pickSelect(page, 'Fair minter', new RegExp(`^${created.asset}:`));
    await page.getByLabel('Quantity', { exact: true }).fill('1');
    const sent = await party.submitAndApprove('Fair Mint', 'bitcoin');
    note(sent);
    expect(sent.confirmText).toContain(created.asset);
    expect(sent.confirmText).toContain('Quantity');
    expect(sent.confirmText).toContain('1');

    await chain.mineBtcAndSync();
    const message = await cpMessage(sent.txid, 'fairmint');
    expect(field(message, 'asset')).toBe(created.asset);
    expect(Number(field(message, 'quantity'))).toBe(UNITS);
    expect(await chain.cpBalance(p.address, created.asset)).toBe(beforeAsset + UNITS);
    // The minter owner and buyer are the same fresh address, so its XCP debit and
    // credit cancel while the asset balance still proves the paid mint landed.
    expect(await chain.cpBalance(p.address, 'XCP')).toBe(beforeXcp);
});

test('advanced counterparty attach: refuses missing and malformed asset amounts', async ({ party }) => {
    const { page } = party;
    await openAdvanced(party);
    await chooseAction(page, 'Attach (ATTACH)');
    await fillFields(page, { AMOUNT: '0' });
    await expect(page.getByRole('alert').filter({ hasText: 'TICK is required' })).toBeVisible();
    await expect(page.getByRole('alert').filter({
        hasText: 'AMOUNT must be a positive decimal with at most 8 places',
    })).toBeVisible();
    await page.getByRole('main').getByRole('button', { name: 'Sign Action', exact: true }).click();
    await expectNoConfirm(page);
});

test('advanced counterparty attach: attaches a balance and proves the destination UTXO', async ({ party }) => {
    const { page } = party;
    const p = party.protocols.counterparty;
    const before = await chain.cpBalance(p.address, created.asset);

    await openAdvanced(party);
    await chooseAction(page, 'Attach (ATTACH)');
    await fillFields(page, { TICK: created.asset, AMOUNT: '1', UTXO_VALUE: '1000' });
    const sent = await party.submitAndApprove('Sign Action', 'bitcoin');
    note(sent);
    expect(sent.confirmText).toContain(`Attach 1 ${created.asset} to a UTXO`);

    await chain.mineBtcAndSync();
    const message = await cpMessage(sent.txid, 'attach');
    expect(field(message, 'asset')).toBe(created.asset);
    expect(Number(field(message, 'quantity'))).toBe(UNITS);
    const attached = await findAssetOutpoint(sent.txid, created.asset);
    expect(attached, 'no output holds the attached balance').toBeTruthy();
    expect(Number(attached.row.quantity)).toBe(UNITS);
    expect(Math.round(Number(attached.tx.vout[Number(attached.outpoint.split(':')[1])].value) * UNITS)).toBe(1000);
    expect(await chain.cpBalance(p.address, created.asset)).toBe(before - UNITS);
    created.attachedOutpoint = attached.outpoint;
});

test('advanced counterparty movetoutxo: refuses malformed and missing destinations', async ({ party }) => {
    const { page } = party;
    await openAdvanced(party);
    await chooseAction(page, 'Move to UTXO (MOVETOUTXO)');
    await fillFields(page, { UTXO: 'not-an-outpoint' });
    await expect(page.getByRole('alert').filter({ hasText: 'DESTINATION is required' })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'UTXO must use txid:vout form' })).toBeVisible();
    await page.getByRole('main').getByRole('button', { name: 'Sign Action', exact: true }).click();
    await expectNoConfirm(page);
});

test('advanced counterparty movetoutxo: moves the attached balance to the entered address', async ({ party }) => {
    const { page } = party;
    const p = party.protocols.counterparty;
    const before = await chain.cpBalance(p.address, created.asset);
    // A second address, not the source: the wallet holds one address per imported key, so this is a fresh one.
    created.moveDestination = p.recipient();
    await openAdvanced(party);
    await chooseAction(page, 'Move to UTXO (MOVETOUTXO)');
    await fillFields(page, {
        UTXO: created.attachedOutpoint,
        DESTINATION: created.moveDestination,
        UTXO_VALUE: '2000',
    });
    const sent = await party.submitAndApprove('Sign Action', 'bitcoin');
    note(sent);
    confirms.movetoutxo = sent.confirmText;

    await chain.mineBtcAndSync();
    const message = await cpMessage(sent.txid, 'utxomove');
    expect(field(message, 'source')).toBe(created.attachedOutpoint);
    expect(field(message, 'destination_address')).toBe(created.moveDestination);
    expect(field(message, 'asset')).toBe(created.asset);
    expect(Number(field(message, 'quantity'))).toBe(UNITS);
    const tx = await confirmedBitcoinTx(sent.txid);
    const [sourceTxid, sourceVout] = created.attachedOutpoint.split(':');
    expect(tx.vin.some((input) => input.txid === sourceTxid && input.vout === Number(sourceVout))).toBe(true);
    expect(chain.outputsTo(tx, created.moveDestination)).toBeGreaterThanOrEqual(2000);
    expect((await utxoBalances(created.attachedOutpoint)).some((row) => row.asset === created.asset)).toBe(false);
    const moved = await findAssetOutpoint(sent.txid, created.asset);
    expect(moved, 'the moved balance has no destination UTXO').toBeTruthy();
    expect(Number(moved.row.quantity)).toBe(UNITS);
    const movedVout = Number(moved.outpoint.split(':')[1]);
    expect(moved.tx.vout[movedVout].scriptPubKey.address, 'the asset UTXO is not paid to the destination').toBe(created.moveDestination);
    expect(await chain.cpBalance(p.address, created.asset)).toBe(before);
    created.movedOutpoint = moved.outpoint;
});

test('advanced counterparty detach: refuses a malformed outpoint', async ({ party }) => {
    const { page } = party;
    await openAdvanced(party);
    await chooseAction(page, 'Detach (DETACH)');
    await fillFields(page, { UTXO: 'missing-vout' });
    await expect(page.getByRole('alert').filter({ hasText: 'UTXO must use txid:vout form' })).toBeVisible();
    await page.getByRole('main').getByRole('button', { name: 'Sign Action', exact: true }).click();
    await expectNoConfirm(page);
});

test('advanced counterparty detach: detaches to the entered address and proves the balance credit', async ({ party }) => {
    const { page } = party;
    const destination = party.protocols.counterparty.recipient();
    const before = await chain.cpBalance(destination, created.asset);
    // The moved balance now sits at another address, so attach one more unit to a UTXO this wallet owns.
    await openAdvanced(party);
    await chooseAction(page, 'Attach (ATTACH)');
    await fillFields(page, { TICK: created.asset, AMOUNT: '1', UTXO_VALUE: '1000' });
    const attachSent = await party.submitAndApprove('Sign Action', 'bitcoin');
    note(attachSent);
    await chain.mineBtcAndSync();
    const attachedAgain = await findAssetOutpoint(attachSent.txid, created.asset);
    expect(attachedAgain, 'no output holds the second attached balance').toBeTruthy();
    created.detachOutpoint = attachedAgain.outpoint;
    await openAdvanced(party);
    await chooseAction(page, 'Detach (DETACH)');
    await fillFields(page, { UTXO: created.detachOutpoint, DESTINATION: destination });
    const sent = await party.submitAndApprove('Sign Action', 'bitcoin');
    note(sent);
    confirms.detach = sent.confirmText;
    confirms.detachDestination = destination;

    await chain.mineBtcAndSync();
    const message = await cpMessage(sent.txid, 'detach');
    expect(field(message, 'destination')).toBe(destination);
    const tx = await confirmedBitcoinTx(sent.txid);
    const [sourceTxid, sourceVout] = created.detachOutpoint.split(':');
    expect(tx.vin.some((input) => input.txid === sourceTxid && input.vout === Number(sourceVout))).toBe(true);
    expect((await utxoBalances(created.detachOutpoint)).some((row) => row.asset === created.asset)).toBe(false);
    expect(await chain.cpBalance(destination, created.asset)).toBe(before + UNITS);
});

// PW-FIX-OPRETURN: the wallet composes with OP_RETURN and does not switch encoding when the
// message is too big, so the server refuses the compose. Flips to a pass with the fix build.
test('advanced counterparty: fairminter with a 120-character description composes and lands', async ({ party }) => {
    const { page } = party;
    const p = party.protocols.counterparty;
    const asset = chain.randomAssetName('PW');
    const description = 'L'.repeat(120);
    // The first compose is refused by design (one OP_RETURN per transaction) and the wallet retries as multisig;
    // the browser logs the refused first attempt. The on-chain asserts below prove the retry landed.
    party.tolerate('PW-OPRETURN-FIRST-TRY', 'the first fairminter compose with encoding=opreturn returns 400 before the multisig retry', (c) => /status of 400/.test(c.text) && /\/compose\/fairminter\?/.test(c.url || '') && /encoding=opreturn/.test(c.url || '') && /description=L{120}\b/.test(c.url || ''));
    const before = await chain.cpBalance(p.address, asset);

    await openAdvanced(party);
    await chooseAction(page, 'Fairminter (FAIRMINTER)');
    await fillFields(page, {
        TICK: asset,
        LOT_PRICE: '1',
        LOT_SIZE: '1',
        MAX_MINT_PER_TX: '2',
        HARD_CAP: '20',
        PREMINT_QUANTITY: '4',
        DIVISIBLE: '1',
        DESCRIPTION: description,
    });
    const sent = await party.submitAndApprove('Sign Action', 'bitcoin');
    note(sent);
    expect(sent.confirmText).toContain(`Create fair minter for ${asset}`);

    await chain.mineBtcAndSync();
    const message = await cpMessage(sent.txid, 'fairminter');
    expect(field(message, 'asset')).toBe(asset);
    expect(Number(field(message, 'price'))).toBe(UNITS);
    expect(Number(field(message, 'quantity_by_price', 'quantityByPrice'))).toBe(UNITS);
    expect(Number(field(message, 'max_mint_per_tx', 'maxMintPerTx'))).toBe(2 * UNITS);
    expect(Number(field(message, 'hard_cap', 'hardCap'))).toBe(20 * UNITS);
    expect(Number(field(message, 'premint_quantity', 'premintQuantity'))).toBe(4 * UNITS);
    expect(field(message, 'divisible')).toBe(true);
    expect(field(message, 'description')).toBe(description);

    const minters = rowsOf(await chain.cp(`/v2/assets/${asset}/fairminters?status=open&verbose=true`));
    const minter = minters.find((row) => row.asset === asset && row.status === 'open');
    expect(minter, 'the new fair minter is not open').toBeTruthy();
    expect(field(minter, 'description')).toBe(description);
    expect(await chain.cpBalance(p.address, asset)).toBe(before + 4 * UNITS);
});

// PW-FIX-CONFIRM-DETAILS: the confirm screen for Movetoutxo shows no outpoint and no destination.
test('advanced counterparty movetoutxo: confirm screen names the outpoint and the destination', async ({ party }) => {
    expect(confirms.movetoutxo, 'the movetoutxo send did not run').toBeTruthy();
    expect(confirms.movetoutxo).toContain(created.attachedOutpoint);
});

// PW-UTXO-DEST-ROW (fixed in lane pw-fix-utxo-dest): the Move to UTXO confirm modal shows a Destination address row.
test('advanced counterparty movetoutxo: confirm screen shows a Destination address row', async () => {
    expect(confirms.movetoutxo, 'the movetoutxo send did not run').toBeTruthy();
    expect(created.moveDestination).toBeTruthy();
    expect(confirms.movetoutxo).toContain('Destination address ' + created.moveDestination);
});

// PW-FIX-CONFIRM-DETAILS: same check for Detach (marked once its confirm text is read).
test('advanced counterparty detach: confirm screen names the outpoint and the destination', async () => {
    expect(confirms.detach, 'the detach send did not run').toBeTruthy();
    expect(confirms.detach).toContain(created.detachOutpoint);
    expect(confirms.detach).toContain(confirms.detachDestination);
});

test('advanced dogeparty: hides fair minting and UTXO actions', async ({ party }) => {
    const { page } = party;
    await party.useChain('dogeparty');
    await openAdvanced(party, 'dogecoin');
    await actionPicker(page).click();
    const list = page.getByRole('listbox', { name: 'Action', exact: true });
    await expect(list).toBeVisible();
    await expect(list.getByRole('option', { name: 'Send (SEND)', exact: true })).toBeVisible();
    for (const option of CP_ONLY_OPTIONS) {
        await expect(list.getByRole('option', { name: option, exact: true })).toHaveCount(0);
    }
    await page.keyboard.press('Escape');
    // Last in the file on purpose: this leaves the wallet on Dogecoin, where Fair mint is refused.
    await openFairMint(page);
    await expect(page.getByRole('alert').filter({ hasText: 'Fair mint is not available on Dogeparty.' })).toBeVisible();
});
