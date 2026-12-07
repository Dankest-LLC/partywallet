// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Token setup actions on Counterparty and Dogeparty regtest. Each successful
// action is mined and checked through the protocol API, not wallet UI state.
import { test, expect, chain } from '../../party-regtest/fixture.js';
import {
    amountUnits,
    assertIssuance,
    assertNoConfirm,
    createAsset,
    destructionRecord,
    invalidOwner,
    invalidOwnerMessage,
    numericAssetName,
    openActionAs,
    prepareOwnedAction,
    protocolBalance,
    setupState,
    submitFor,
} from '../../party-regtest/tokens-setup-helpers.js';

test.describe.configure({ mode: 'serial' });

const MAIN_QUANTITY = '20';
const SUB_QUANTITY = '3';
const NUMERIC_QUANTITY = '5';
const MINT_QUANTITY = '4';
const RESET_QUANTITY = '15';
const DESTROY_QUANTITY = '2';
const DESTROY_TAG = 'expired allocation';
const UPDATED_DESCRIPTION = 'updated protocol description';

// The field description is the message plus a counter or error summary, so match the message inside it.
const expectMessage = (field, message) => expect(field).toHaveAccessibleDescription(
    new RegExp(String(message).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
);
const tickerField = (page) => page.getByLabel('Ticker', { exact: true });
const descriptionField = (page) => page.getByLabel('Description', { exact: true });
const ownerField = (page) => page.getByLabel('New owner address', { exact: true });
const amountField = (page) => page.getByRole('textbox', { name: /^Amount/ });
const resetAmountField = (page) => page.getByLabel('New supply', { exact: true });
const lockConfirmField = (page) => page.getByLabel('Type LOCK to confirm', { exact: true });

async function wizardRefusal(party, key) {
    const { page } = party;
    await openActionAs(party, 'Issue token', key, tickerField);
    await page.getByRole('main').getByRole('button', { name: 'Issue Token', exact: true }).last().click();
    await expectMessage(tickerField(page), 'Ticker is required.');
    await assertNoConfirm(page);
}

async function wizardSuccess(party, key) {
    const main = await createAsset(party, key, {
        type: 'Named',
        ticker: chain.randomAssetName(),
        quantity: MAIN_QUANTITY,
        divisible: true,
        description: 'regtest owner token',
    });
    const numeric = await createAsset(party, key, {
        type: 'Numeric',
        ticker: numericAssetName(),
        quantity: NUMERIC_QUANTITY,
        divisible: true,
        description: 'regtest numeric token',
    });
    setupState[key] = { main, numeric };
}

// PW-SUBASSET-REFUSED: the compose check compares the on-chain numeric name with PARENT.CHILD and refuses a subtoken.
async function subtokenSuccess(party, key) {
    const parent = setupState[key].main;
    await createAsset(party, key, {
        type: 'Subasset',
        parent: parent.asset,
        ticker: `SUB${chain.randomAssetName('').slice(0, 5)}`,
        quantity: SUB_QUANTITY,
        divisible: false,
        description: 'regtest child token',
    });
}

async function descriptionRefusal(party, key) {
    const { page } = party;
    await prepareOwnedAction(party, key, 'Update description', setupState[key].main.asset, descriptionField);
    await descriptionField(page).fill('');
    await page.getByRole('main').getByRole('button', { name: 'Update Description', exact: true }).last().click();
    await expectMessage(descriptionField(page), 'Enter the new description.');
    await assertNoConfirm(page);
}

async function descriptionSuccess(party, key) {
    const { page } = party;
    const protocol = party.protocols[key];
    const asset = setupState[key].main.asset;
    const before = await protocolBalance(key, protocol.address, asset);
    await descriptionField(page).fill(UPDATED_DESCRIPTION);
    const sent = await submitFor(party, key, 'Update Description');
    expect(sent.confirmText).toContain(asset);
    await assertIssuance(party, key, sent.txid, {
        asset, quantity: '0', divisible: true, description: UPDATED_DESCRIPTION,
    });
    expect(await protocolBalance(key, protocol.address, asset)).toBe(before);
}

async function transferRefusal(party, key) {
    const { page } = party;
    await prepareOwnedAction(party, key, 'Transfer ownership', setupState[key].numeric.asset, ownerField);
    await ownerField(page).fill(invalidOwner(key));
    await page.getByRole('main').getByRole('button', { name: 'Transfer Ownership', exact: true }).last().click();
    await expectMessage(ownerField(page), invalidOwnerMessage(key));
    await assertNoConfirm(page);
}

async function transferSuccess(party, key) {
    const { page } = party;
    const protocol = party.protocols[key];
    const asset = setupState[key].numeric.asset;
    const destination = protocol.recipient();
    const before = await protocolBalance(key, protocol.address, asset);
    await ownerField(page).fill(destination);
    const sent = await submitFor(party, key, 'Transfer Ownership');
    expect(sent.confirmText).toContain(asset);
    expect(sent.confirmText).toContain(destination);
    await assertIssuance(party, key, sent.txid, {
        asset, quantity: '0', divisible: true, destination, description: setupState[key].numeric.description,
    });
    expect(await protocolBalance(key, protocol.address, asset)).toBe(before);
}

async function mintRefusal(party, key) {
    const { page } = party;
    await prepareOwnedAction(party, key, 'Mint', setupState[key].main.asset, amountField);
    await amountField(page).fill('0');
    await page.getByRole('main').getByRole('button', { name: 'Mint', exact: true }).last().click();
    await expectMessage(amountField(page), 'Amount must be a positive number.');
    await assertNoConfirm(page);
}

async function mintSuccess(party, key) {
    const { page } = party;
    const protocol = party.protocols[key];
    const asset = setupState[key].main.asset;
    const before = await protocolBalance(key, protocol.address, asset);
    await amountField(page).fill(MINT_QUANTITY);
    const sent = await submitFor(party, key, 'Mint');
    expect(sent.confirmText).toContain(asset);
    expect(sent.confirmText).toContain(MINT_QUANTITY);
    await assertIssuance(party, key, sent.txid, {
        asset, quantity: MINT_QUANTITY, divisible: true, description: UPDATED_DESCRIPTION,
    });
    const after = await protocolBalance(key, protocol.address, asset);
    expect(after - before).toBe(amountUnits(MINT_QUANTITY, true));
}

async function resetSupplyRefusal(party, key) {
    const { page } = party;
    await prepareOwnedAction(party, key, 'Reset supply', setupState[key].main.asset, resetAmountField);
    await resetAmountField(page).fill('');
    await page.getByRole('main').getByRole('button', { name: 'Reset Supply', exact: true }).last().click();
    await expect(page.getByRole('alert').filter({ hasText: 'Enter the new supply.' })).toHaveText('Enter the new supply.');
    await assertNoConfirm(page);
}

async function resetSupplySuccess(party, key) {
    const { page } = party;
    const protocol = party.protocols[key];
    const asset = setupState[key].main.asset;
    const before = await protocolBalance(key, protocol.address, asset);
    await resetAmountField(page).fill(RESET_QUANTITY);
    const sent = await submitFor(party, key, 'Reset Supply');
    expect(sent.confirmText).toContain(asset);
    expect(sent.confirmText).toContain(RESET_QUANTITY);
    await assertIssuance(party, key, sent.txid, {
        asset, quantity: RESET_QUANTITY, divisible: true, reset: true, description: UPDATED_DESCRIPTION,
    });
    const after = await protocolBalance(key, protocol.address, asset);
    expect(after).toBe(amountUnits(RESET_QUANTITY, true));
    expect(after - before).toBe(amountUnits(RESET_QUANTITY, true) - before);
}

async function destroyRefusal(party, key) {
    const { page } = party;
    const asset = setupState[key].main.asset;
    await prepareOwnedAction(party, key, 'Destroy', asset, amountField);
    await amountField(page).fill('999');
    // The message names the real on-chain balance, which a failed Dogeparty reset leaves at the pre-reset total.
    const held = (await protocolBalance(key, party.protocols[key].address, asset)) / 1e8;
    await page.getByRole('main').getByRole('button', { name: 'Destroy', exact: true }).last().click();
    await expectMessage(
        amountField(page),
        `This address holds only ${held} ${asset}. Enter an amount at or below that balance.`,
    );
    await assertNoConfirm(page);
}

async function destroySuccess(party, key) {
    const { page } = party;
    const protocol = party.protocols[key];
    const asset = setupState[key].main.asset;
    const before = await protocolBalance(key, protocol.address, asset);
    await amountField(page).fill(DESTROY_QUANTITY);
    await page.getByLabel('Tag', { exact: true }).fill(DESTROY_TAG);
    const sent = await submitFor(party, key, 'Destroy', {
        typedLabel: 'Type "DESTROY" to confirm', typedValue: 'DESTROY',
    });
    expect(sent.confirmText).toContain(asset);
    await protocol.mineAndSync();
    expect(await destructionRecord(key, sent.txid)).toEqual({
        type: 'destroy',
        asset,
        quantity: amountUnits(DESTROY_QUANTITY, true),
        tag: DESTROY_TAG,
        status: 'valid',
    });
    const after = await protocolBalance(key, protocol.address, asset);
    expect(after - before).toBe(-amountUnits(DESTROY_QUANTITY, true));
}

async function lockRefusal(party, key) {
    const { page } = party;
    const asset = setupState[key].main.asset;
    await prepareOwnedAction(party, key, 'Lock', asset, lockConfirmField);
    const supplyLock = page.getByRole('switch', { name: 'Lock supply', exact: true });
    await supplyLock.check();
    await lockConfirmField(page).fill('');
    await page.getByRole('main').getByRole('button', { name: 'Lock Token', exact: true }).last().click();
    await expectMessage(lockConfirmField(page), 'Type LOCK to confirm the permanent lock.');
    await assertNoConfirm(page);
    await lockConfirmField(page).fill('LOCK');
    await supplyLock.uncheck();
    await page.getByRole('main').getByRole('button', { name: 'Lock Token', exact: true }).last().click();
    await expect(page.getByRole('alert').filter({ hasText: 'Select at least one lock to apply.' })).toHaveText('Select at least one lock to apply.');
    await assertNoConfirm(page);
}

async function lockSuccess(party, key) {
    const { page } = party;
    const protocol = party.protocols[key];
    const asset = setupState[key].main.asset;
    const before = await protocolBalance(key, protocol.address, asset);
    await page.getByRole('switch', { name: 'Lock supply', exact: true }).check();
    await lockConfirmField(page).fill('LOCK');
    const sent = await submitFor(party, key, 'Lock Token');
    expect(sent.confirmText).toContain(asset);
    await assertIssuance(party, key, sent.txid, {
        asset, quantity: '0', divisible: true, lock: true, description: UPDATED_DESCRIPTION,
    });
    expect(await protocolBalance(key, protocol.address, asset)).toBe(before);
}

test('wizard counterparty: refuses a missing ticker without opening confirm', async ({ party }) => wizardRefusal(party, 'counterparty'));
test('wizard counterparty: creates named and numeric assets and verifies every field on the API', async ({ party }) => wizardSuccess(party, 'counterparty'));
test('wizard counterparty: creates a subtoken and verifies every field on the API', async ({ party }) => subtokenSuccess(party, 'counterparty'));
test('description counterparty: refuses a missing description without opening confirm', async ({ party }) => descriptionRefusal(party, 'counterparty'));
test('description counterparty: updates text and verifies the issuance on the API', async ({ party }) => descriptionSuccess(party, 'counterparty'));
test('transfer counterparty: refuses a malformed owner address without opening confirm', async ({ party }) => transferRefusal(party, 'counterparty'));
test('transfer counterparty: moves ownership and verifies the destination on the API', async ({ party }) => transferSuccess(party, 'counterparty'));
test('mint counterparty: refuses a non-positive quantity without opening confirm', async ({ party }) => mintRefusal(party, 'counterparty'));
test('mint counterparty: issues more and verifies the message and balance delta on the API', async ({ party }) => mintSuccess(party, 'counterparty'));
test('reset-supply counterparty: refuses a missing new supply without opening confirm', async ({ party }) => resetSupplyRefusal(party, 'counterparty'));
test('reset-supply counterparty: replaces supply and verifies the reset and balance on the API', async ({ party }) => resetSupplySuccess(party, 'counterparty'));
test('destroy counterparty: refuses an amount over balance without opening confirm', async ({ party }) => destroyRefusal(party, 'counterparty'));
test('destroy counterparty: destroys units and verifies quantity, tag, and balance delta on the API', async ({ party }) => destroySuccess(party, 'counterparty'));
test('lock counterparty: refuses missing lock inputs without opening confirm', async ({ party }) => lockRefusal(party, 'counterparty'));
test('lock counterparty: locks supply and verifies the permanent lock on the API', async ({ party }) => lockSuccess(party, 'counterparty'));

test('wizard dogeparty: refuses a missing ticker without opening confirm', async ({ party }) => wizardRefusal(party, 'dogeparty'));
test('wizard dogeparty: creates named and numeric assets and verifies every field on the API', async ({ party }) => wizardSuccess(party, 'dogeparty'));
test('wizard dogeparty: creates a subtoken and verifies every field on the API', async ({ party }) => subtokenSuccess(party, 'dogeparty'));
test('description dogeparty: refuses a missing description without opening confirm', async ({ party }) => descriptionRefusal(party, 'dogeparty'));
test('description dogeparty: updates text and verifies the issuance on the API', async ({ party }) => descriptionSuccess(party, 'dogeparty'));
test('transfer dogeparty: refuses a malformed owner address without opening confirm', async ({ party }) => transferRefusal(party, 'dogeparty'));
test('transfer dogeparty: moves ownership and verifies the destination on the API', async ({ party }) => transferSuccess(party, 'dogeparty'));
test('mint dogeparty: refuses a non-positive quantity without opening confirm', async ({ party }) => mintRefusal(party, 'dogeparty'));
test('mint dogeparty: issues more and verifies the message and balance delta on the API', async ({ party }) => mintSuccess(party, 'dogeparty'));
test('reset-supply dogeparty: refuses a missing new supply without opening confirm', async ({ party }) => resetSupplyRefusal(party, 'dogeparty'));
test('reset-supply dogeparty: replaces supply and verifies the reset and balance on the API', async ({ party }) => resetSupplySuccess(party, 'dogeparty'));
test('destroy dogeparty: refuses an amount over balance without opening confirm', async ({ party }) => destroyRefusal(party, 'dogeparty'));
test('destroy dogeparty: destroys units and verifies quantity, tag, and balance delta on the API', async ({ party }) => destroySuccess(party, 'dogeparty'));
test('lock dogeparty: refuses missing lock inputs without opening confirm', async ({ party }) => lockRefusal(party, 'dogeparty'));
test('lock dogeparty: locks supply and verifies the permanent lock on the API', async ({ party }) => lockSuccess(party, 'dogeparty'));
