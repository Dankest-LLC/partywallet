// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect, chain, ui } from '../../party-regtest/fixture.js';
import {
    DEFAULT_PASSWORD,
    acknowledgeImportNotice,
    addWallet,
    addWalletFromPhrase,
    openWalletPicker,
    readRecoveryPhrase,
    switchToWallet,
} from '../../fixtures/wallet.js';
import { generateBip39Mnemonic } from '../../../../packages/core/src/crypto/mnemonic.js';
import { COUNTERWALLET_WORDLIST } from '../../../../packages/core/src/crypto/counterwallet.js';

test.describe.configure({ mode: 'serial' });

const state = {
    originalWallet: '',
    renamedWallet: `PW Wallet ${chain.randomAssetName('').slice(0, 6)}`,
    createdWallet: `PW Created ${chain.randomAssetName('').slice(0, 6)}`,
    importedWallet: `PW Imported ${chain.randomAssetName('').slice(0, 6)}`,
    legacyWallet: `PW Legacy ${chain.randomAssetName('').slice(0, 6)}`,
    account: `PW Account ${chain.randomAssetName('').slice(0, 6)}`,
    renamedAccount: `PW Renamed ${chain.randomAssetName('').slice(0, 6)}`,
    signatures: {},
};

const main = (page) => page.getByRole('main');

async function expectNoConfirm(page) {
    await expect(page.getByTestId('confirm-modal')).toHaveCount(0);
}

async function rememberOriginalWallet(page) {
    if (state.originalWallet) return state.originalWallet;
    await openWalletPicker(page);
    const row = main(page).locator('button[aria-current="true"]').first();
    await expect(row).toBeVisible();
    const lines = (await row.innerText()).split('\n').map((l) => l.trim()).filter(Boolean);
    // The first line is the avatar initials; the wallet name is the first longer line.
    state.originalWallet = lines.find((l) => l.length > 2) || lines[0];
    return state.originalWallet;
}

async function leaveForHome(page) {
    const home = page.getByRole('navigation', { name: 'Primary navigation' })
        .getByRole('button', { name: 'Home', exact: true });
    if (await home.isVisible().catch(() => false)) await home.click();
}

async function openWalletDetails(page, name) {
    await openWalletPicker(page);
    await main(page).getByRole('list', { name: /Wallets$/ })
        .getByRole('button', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`) })
        .first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Wallet Details' })).toBeVisible();
    const actions = main(page).getByRole('tab', { name: 'Actions' });
    if (await actions.isVisible().catch(() => false)) await actions.click();
}

async function openAddresses(page) {
    await ui.settingsRoot(page);
    await main(page).getByRole('button', { name: /^Wallets\b/ }).first().click();
    await main(page).getByRole('button', { name: /^My Addresses\b/ }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Addresses' })).toBeVisible();
}

async function chooseAddressNetwork(page, coin) {
    const name = ui.COIN_NAME[coin];
    await main(page).getByRole('button', { name: /^Network: / }).first().click();
    await page.getByRole('dialog', { name: 'Network' })
        .getByRole('button', { name: new RegExp(`^Select ${name} regtest`) }).first().click();
}

async function openImportAddress(page, coin, { chooseNetwork = true } = {}) {
    await openAddresses(page);
    await page.getByTestId('address-add-menu').click();
    await page.getByRole('menuitem', { name: 'Import Address' }).click();
    if (chooseNetwork) await chooseAddressNetwork(page, coin);
}

async function openWatchAddress(page) {
    await openAddresses(page);
    await page.getByTestId('address-add-menu').click();
    await page.getByRole('menuitem', { name: 'Watch an address' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Watch an address' })).toBeVisible();
}

async function addressRefusal(party, coin) {
    const { page } = party;
    await openImportAddress(page, coin, { chooseNetwork: false });
    await main(page).getByRole('button', { name: 'Import', exact: true }).click();
    await expect(main(page)).toContainText('Paste a WIF private key.');
    await expect(main(page)).toContainText('Please acknowledge the backup warning before importing.');
    await chooseAddressNetwork(page, coin);
    await main(page).getByRole('checkbox', { name: /backed up by my recovery phrase/ }).check();
    await page.locator('#wif-private-key').fill('not-a-private-key');
    await main(page).getByRole('button', { name: 'Import', exact: true }).click();
    await expect(main(page)).toContainText('That is not a valid private key. Check for a typo, a missing character, or extra text pasted with it.');
    await expectNoConfirm(page);
}

async function addressSuccess(party, coin) {
    const { page } = party;
    const key = chain.freshKey();
    const address = coin === 'bitcoin' ? key.btcAddress : key.dogeAddress;
    // Dogecoin regtest takes the 0xef WIF form, the one the fixture imports with.
    const wif = key.btcWif;
    await openImportAddress(page, coin);
    await main(page).getByRole('checkbox', { name: /backed up by my recovery phrase/ }).check();
    await page.locator('#wif-private-key').fill(wif);
    await main(page).getByRole('button', { name: 'Import', exact: true }).click();
    await expect(page.locator('#wif-private-key')).toBeHidden({ timeout: 60_000 });
    await expect(main(page).getByRole('button', { name: `View address ${address}` })).toBeVisible();
    await expectNoConfirm(page);
}

async function watchSuccess(party, coin) {
    const { page } = party;
    const key = chain.freshKey();
    const address = coin === 'bitcoin' ? key.btcAddress : key.dogeAddress;
    const label = `PW Watch ${chain.randomAssetName('').slice(0, 6)}`;
    await openWatchAddress(page);
    await main(page).getByRole('button', { name: /^Coin: / }).click();
    const pattern = coin === 'bitcoin' ? /^Select Bitcoin regtest/ : /^Select Dogecoin regtest/;
    await page.getByRole('dialog', { name: 'Coin' }).getByRole('button', { name: pattern }).first().click();
    await page.getByLabel('Address', { exact: true }).fill(address);
    await page.getByLabel('Label', { exact: true }).fill(label);
    await main(page).getByRole('button', { name: 'Add', exact: true }).click();
    await openAddresses(page);
    await expect(main(page).getByRole('button', { name: `View address ${address}` })).toBeVisible({ timeout: 60_000 });
    await expectNoConfirm(page);
}

async function signMessageRefusal(party, protocol) {
    const { page } = party;
    const p = await party.useChain(protocol);
    await ui.openMenuItem(page, 'Sign message');
    await ui.chooseNetwork(page, p.coin);
    await main(page).getByRole('button', { name: 'Sign Message', exact: true }).click();
    await expect(main(page)).toContainText('Type a message to sign.');
    await expectNoConfirm(page);
}

async function signMessageSuccess(party, protocol) {
    const { page } = party;
    const p = await party.useChain(protocol);
    const message = `PartyWallet ${protocol} ${chain.randomAssetName()}`;
    await ui.openMenuItem(page, 'Sign message');
    await ui.chooseNetwork(page, p.coin);
    const signer = main(page).getByRole('textbox', { name: 'Signing address', exact: true });
    await expect(signer).toBeVisible();
    if ((await signer.inputValue()) !== p.address) {
        await main(page).getByRole('button', { name: 'Choose address', exact: true }).click();
        await page.getByRole('dialog').getByRole('button', { name: new RegExp(p.address) }).first().click();
    }
    await expect(signer).toHaveValue(p.address);
    await page.getByLabel('Message', { exact: true }).fill(message);
    const password = page.getByLabel('Password', { exact: true });
    if (await password.isVisible().catch(() => false)) await password.fill(DEFAULT_PASSWORD);
    await main(page).getByRole('button', { name: 'Sign Message', exact: true }).click();
    const result = main(page).getByRole('textbox', { name: 'Signature', exact: true });
    await expect(result).not.toContainText('The signature appears here after you sign.');
    const signature = (await result.innerText()).trim();
    expect(signature.length).toBeGreaterThan(40);
    state.signatures[protocol] = { message, signature, address: p.address, coin: p.coin };
    await expectNoConfirm(page);
}

async function openVerify(page, coin) {
    await ui.openMenuItem(page, 'Verify signature');
    await ui.chooseNetwork(page, coin);
}

async function verifyRefusal(party, protocol) {
    const { page } = party;
    await openVerify(page, party.protocols[protocol].coin);
    // The form keeps the last values it held, so empty every field before the refusal.
    for (const field of ['Address', 'Message', 'Signature']) await page.getByLabel(field, { exact: true }).fill('');
    await main(page).getByRole('button', { name: 'Verify Signature', exact: true }).click();
    await expect(main(page)).toContainText('Enter the signer address.');
    await expect(main(page)).toContainText('Enter the original message.');
    await expect(main(page)).toContainText('Enter the signature.');
    await expectNoConfirm(page);
}

async function verifySuccess(party, protocol) {
    const { page } = party;
    const signed = state.signatures[protocol];
    expect(signed, `${protocol} signature was not created`).toBeTruthy();
    await openVerify(page, signed.coin);
    await page.getByLabel('Address', { exact: true }).fill(signed.address);
    await page.getByLabel('Message', { exact: true }).fill(signed.message);
    await page.getByLabel('Signature', { exact: true }).fill(signed.signature);
    await main(page).getByRole('button', { name: 'Verify Signature', exact: true }).click();
    await expect(main(page).getByText(/^Valid signature\./)).toBeVisible();
    await page.getByLabel('Message', { exact: true }).fill(`${signed.message}!`);
    await main(page).getByRole('button', { name: 'Verify Signature', exact: true }).click();
    await expect(main(page).getByText(/^Invalid signature\./)).toBeVisible();
    await expectNoConfirm(page);
}

async function openAccounts(page) {
    await ui.settingsRoot(page);
    await main(page).getByRole('button', { name: /^Wallets\b/ }).first().click();
    await main(page).getByRole('button', { name: /^My Accounts\b/ }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: /^(My )?Accounts$/ })).toBeVisible();
}

async function openAddAccount(page) {
    await openAccounts(page);
    await page.getByRole('banner').getByRole('button', { name: 'Add Account', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Add Account' })).toBeVisible();
}

async function openAccountDetails(page, name) {
    await openAccounts(page);
    await main(page).getByRole('list').getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Account Details' })).toBeVisible();
}

async function makeBitcoinPsbt(party) {
    await party.useChain('counterparty');
    const txids = party.funding.bitcoin.btcTxids;
    for (const txid of txids) {
        const tx = await chain.btcTx(txid);
        const vout = tx.vout.findIndex((row) => chain.outputsTo({ vout: [row] }, party.key.btcAddress) === 100_000_000);
        if (vout < 0) continue;
        const to = party.protocols.counterparty.recipient();
        const bare = await chain.btc('createpsbt', [[{ txid, vout }], [{ [to]: 0.9999 }]]);
        const psbt = await chain.btc('utxoupdatepsbt', [bare]);
        return { psbt, txid, vout, to, amount: 99_990_000 };
    }
    throw new Error('no one-BTC fixture output was available for the PSBT');
}

test('addresses counterparty: refuses a malformed WIF without confirmation', async ({ party }) => {
    await rememberOriginalWallet(party.page);
    await addressRefusal(party, 'bitcoin');
});
test('addresses counterparty: imports a Bitcoin regtest key into the local address list', async ({ party }) => {
    await addressSuccess(party, 'bitcoin');
});

test('addresses dogeparty: refuses a malformed WIF without confirmation', async ({ party }) => {
    await addressRefusal(party, 'dogecoin');
});

test('addresses dogeparty: imports a Dogecoin regtest key into the local address list', async ({ party }) => {
    await addressSuccess(party, 'dogecoin');
});

test('watch-address counterparty: refuses a missing address without confirmation', async ({ party }) => {
    await openWatchAddress(party.page);
    await main(party.page).getByRole('button', { name: 'Add', exact: true }).click();
    await expect(main(party.page)).toContainText('Enter an address.');
    await expectNoConfirm(party.page);
});

test('watch-address counterparty: stores a Bitcoin regtest watch-only address', async ({ party }) => {
    await watchSuccess(party, 'bitcoin');
});

test('watch-address dogeparty: refuses a missing address without confirmation', async ({ party }) => {
    await openWatchAddress(party.page);
    await main(party.page).getByRole('button', { name: /^Coin: / }).click();
    await party.page.getByRole('dialog', { name: 'Coin' })
        .getByRole('button', { name: /^Select Dogecoin regtest/ }).first().click();
    await main(party.page).getByRole('button', { name: 'Add', exact: true }).click();
    await expect(main(party.page)).toContainText('Enter an address.');
    await expectNoConfirm(party.page);
});

test('watch-address dogeparty: stores a Dogecoin regtest watch-only address', async ({ party }) => {
    await watchSuccess(party, 'dogecoin');
});

test('sign-message counterparty: refuses a missing message without confirmation', async ({ party }) => {
    await signMessageRefusal(party, 'counterparty');
});

test('sign-message counterparty: signs a message with the imported Bitcoin key', async ({ party }) => {
    await signMessageSuccess(party, 'counterparty');
});

test('sign-message dogeparty: refuses a missing message without confirmation', async ({ party }) => {
    await signMessageRefusal(party, 'dogeparty');
});

test('sign-message dogeparty: signs a message with the imported Dogecoin key', async ({ party }) => {
    await signMessageSuccess(party, 'dogeparty');
});

test('verify-signature counterparty: refuses missing signature fields without confirmation', async ({ party }) => {
    await verifyRefusal(party, 'counterparty');
});

test('verify-signature counterparty: accepts the signature then rejects a one-character message change', async ({ party }) => {
    await verifySuccess(party, 'counterparty');
});

test('verify-signature dogeparty: refuses missing signature fields without confirmation', async ({ party }) => {
    await verifyRefusal(party, 'dogeparty');
});

test('verify-signature dogeparty: accepts the signature then rejects a one-character message change', async ({ party }) => {
    await verifySuccess(party, 'dogeparty');
});

test('sign-psbt counterparty: refuses malformed transaction code without confirmation', async ({ party }) => {
    const { page } = party;
    await ui.openMenuItem(page, 'Sign transaction');
    await ui.chooseNetwork(page, 'bitcoin');
    await page.getByLabel('Unsigned transaction code', { exact: true }).fill('deadbeef');
    await main(page).getByRole('button', { name: 'Sign Transaction', exact: true }).click();
    await expect(page.getByTestId('psbt-sign-paste-error'))
        .toContainText("This code isn't a PSBT. A PSBT starts with 70736274ff.");
    await expectNoConfirm(page);
});

test('sign-psbt counterparty: signs and broadcasts a Bitcoin PSBT and the node confirms its output', async ({ party }) => {
    const { page } = party;
    const prepared = await makeBitcoinPsbt(party);
    await ui.openMenuItem(page, 'Sign transaction');
    await ui.chooseNetwork(page, 'bitcoin');
    await expect(main(page)).toContainText(party.key.btcAddress);
    await page.getByLabel('Unsigned transaction code', { exact: true }).fill(prepared.psbt);
    await main(page).getByRole('button', { name: 'Sign Transaction', exact: true }).click();
    const confirmText = await ui.approveConfirm(page);
    expect(confirmText).toContain(prepared.to);
    await expect(page.getByTestId('signed-tx-hex')).toBeVisible({ timeout: 120_000 });
    const mark = party.log.broadcasts.length;
    await main(page).getByRole('button', { name: 'Broadcast', exact: true }).click();
    await expect.poll(() => party.log.broadcasts.slice(mark).find((row) => row.coin === 'bitcoin' && row.txid)?.txid || null,
        { timeout: 120_000 }).not.toBeNull();
    const txid = party.log.broadcasts.slice(mark).find((row) => row.coin === 'bitcoin' && row.txid).txid;
    fs.appendFileSync(path.join(process.env.PW_REGTEST_SCRATCH || path.join(os.tmpdir(), 'party-regtest'), 'txids.jsonl'), `${JSON.stringify({ test: test.info().title, chain: 'counterparty', txid })}\n`);
    await chain.mineBtcAndSync();
    const tx = await chain.poll(async () => {
        const found = await chain.btcTx(txid);
        return found?.confirmations >= 1 ? found : null;
    });
    expect(tx?.confirmations).toBeGreaterThanOrEqual(1);
    expect(chain.outputsTo(tx, prepared.to)).toBe(prepared.amount);
});

test('wallet-rename counterparty: refuses an empty wallet name without confirmation', async ({ party }) => {
    const { page } = party;
    await openWalletDetails(page, state.originalWallet);
    await main(page).getByRole('button', { name: /^Edit wallet\b/ }).click();
    const name = page.getByLabel('Wallet name', { exact: true });
    await name.fill(' ');
    await expect(main(page).getByRole('button', { name: 'Save Changes', exact: true })).toBeDisabled();
    await expectNoConfirm(page);
});

test('wallet-rename counterparty: persists the new wallet name', async ({ party }) => {
    const { page } = party;
    await openWalletDetails(page, state.originalWallet);
    await main(page).getByRole('button', { name: /^Edit wallet\b/ }).click();
    await page.getByLabel('Wallet name', { exact: true }).fill(state.renamedWallet);
    await main(page).getByRole('button', { name: 'Save Changes', exact: true }).click();
    await expect(main(page).getByText(state.renamedWallet, { exact: true }).first()).toBeVisible();
    await expectNoConfirm(page);
});

test('add-account counterparty: refuses an empty account name without confirmation', async ({ party }) => {
    const { page } = party;
    await openAddAccount(page);
    const name = page.getByLabel('Account name', { exact: true });
    await name.fill(' ');
    await main(page).getByRole('button', { name: 'Add Account', exact: true }).click();
    await expect(main(page)).toContainText('Account name is required.');
    await expectNoConfirm(page);
});

test('add-account counterparty: creates a named account with chain addresses', async ({ party }) => {
    const { page } = party;
    await openAddAccount(page);
    await page.getByLabel('Account name', { exact: true }).fill(state.account);
    await main(page).getByRole('button', { name: 'Add Account', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Add Account' })).toBeHidden({ timeout: 60_000 });
    await openAccounts(page);
    await expect(main(page).getByRole('button', { name: new RegExp(`^${state.account}`) })).toBeVisible();
    await expectNoConfirm(page);
});

test('account-rename counterparty: refuses an empty account name without confirmation', async ({ party }) => {
    const { page } = party;
    await openAccountDetails(page, state.account);
    await main(page).getByRole('button', { name: /^Edit account\b/ }).click();
    const name = page.getByLabel('Account name', { exact: true });
    await name.fill(' ');
    await expect(main(page).getByRole('button', { name: 'Save Changes', exact: true })).toBeDisabled();
    await expectNoConfirm(page);
});

test('account-rename counterparty: persists the new account name', async ({ party }) => {
    const { page } = party;
    await openAccountDetails(page, state.account);
    await main(page).getByRole('button', { name: /^Edit account\b/ }).click();
    await page.getByLabel('Account name', { exact: true }).fill(state.renamedAccount);
    await main(page).getByRole('button', { name: 'Save Changes', exact: true }).click();
    await expect(main(page).getByText(state.renamedAccount, { exact: true }).first()).toBeVisible();
    await expectNoConfirm(page);
});

test('wallet-backup counterparty: refuses missing backup passwords without confirmation', async ({ party }) => {
    const { page } = party;
    await openWalletDetails(page, state.renamedWallet);
    await main(page).getByRole('button', { name: /^Export Backup\b/ }).click();
    await main(page).getByRole('button', { name: 'Export Backup', exact: true }).click();
    await expect(main(page)).toContainText('Choose a backup password.');
    await expect(main(page)).toContainText('Confirm the backup password.');
    await expectNoConfirm(page);
});

test('wallet-backup counterparty: downloads a nonempty encrypted wallet backup', async ({ party }) => {
    const { page } = party;
    await openWalletDetails(page, state.renamedWallet);
    await main(page).getByRole('button', { name: /^Export Backup\b/ }).click();
    await page.getByLabel('Backup password', { exact: true }).fill(DEFAULT_PASSWORD);
    await page.getByLabel('Confirm backup password', { exact: true }).fill(DEFAULT_PASSWORD);
    const download = page.waitForEvent('download');
    await main(page).getByRole('button', { name: 'Export Backup', exact: true }).click();
    const saved = await download;
    const stream = await saved.createReadStream();
    let size = 0;
    for await (const chunk of stream) size += chunk.length;
    expect(size).toBeGreaterThan(0);
    expect(saved.suggestedFilename()).toMatch(/\.partywallet$/);
    await expectNoConfirm(page);
});

test('add-wallet counterparty create: refuses a short password without confirmation', async ({ party }) => {
    const { page } = party;
    await openWalletPicker(page);
    await page.getByRole('banner').getByRole('button', { name: 'Add Wallet', exact: true }).click();
    await page.getByRole('button', { name: 'Create New Wallet', exact: true }).click();
    await page.getByLabel('Password', { exact: true }).fill('short');
    await page.getByLabel(/^Confirm( password)?$/).fill('short');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(main(page)).toContainText('Password must be at least 8 characters.');
    await expectNoConfirm(page);
    await leaveForHome(page);
});

test('add-wallet counterparty create: creates a wallet and restores the funded wallet as active', async ({ party }) => {
    const words = await addWallet(party.page, { name: state.createdWallet, password: DEFAULT_PASSWORD, ads: 'off' });
    expect(words).toHaveLength(12);
    await switchToWallet(party.page, state.renamedWallet);
    await expectNoConfirm(party.page);
});

test('wallet-remove counterparty: refuses a mismatched confirmation name without confirmation', async ({ party }) => {
    const { page } = party;
    await openWalletDetails(page, state.createdWallet);
    await main(page).getByRole('button', { name: /^Remove wallet\b/i }).click();
    await page.getByLabel('Confirm wallet name', { exact: true }).fill('wrong wallet');
    await main(page).getByRole('button', { name: 'Remove Wallet', exact: true }).click();
    await expect(main(page)).toContainText(`Type the wallet name, ${state.createdWallet}, to remove it.`);
    await expectNoConfirm(page);
});

test('wallet-remove counterparty: removes the named disposable wallet', async ({ party }) => {
    const { page } = party;
    await openWalletDetails(page, state.createdWallet);
    await main(page).getByRole('button', { name: /^Remove wallet\b/i }).click();
    await page.getByLabel('Confirm wallet name', { exact: true }).fill(state.createdWallet);
    await main(page).getByRole('button', { name: 'Remove Wallet', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: /^(My )?Wallets$/ })).toBeVisible({ timeout: 60_000 });
    await expect(main(page).getByText(state.createdWallet, { exact: true })).toHaveCount(0);
    await expectNoConfirm(page);
});

test('add-wallet counterparty import: refuses a recovery phrase with the wrong word count', async ({ party }) => {
    const { page } = party;
    await openWalletPicker(page);
    await page.getByRole('banner').getByRole('button', { name: 'Add Wallet', exact: true }).click();
    await page.getByRole('button', { name: 'Import Wallet', exact: true }).click();
    await page.getByRole('textbox', { name: /^Recovery phrase/ }).fill('abandon ability');
    await page.getByLabel('Wallet name', { exact: true }).fill('Rejected import');
    await page.getByLabel('Password', { exact: true }).fill(DEFAULT_PASSWORD);
    await page.getByLabel(/^Confirm( password)?$/).fill(DEFAULT_PASSWORD);
    await main(page).getByRole('button', { name: 'Import', exact: true }).click();
    await expect(main(page)).toContainText('Expected 12, 15, 18, 21, or 24 words, got 2.');
    await expectNoConfirm(page);
    await leaveForHome(page);
});

test('add-wallet counterparty import: imports a fresh standard recovery phrase', async ({ party }) => {
    const words = generateBip39Mnemonic(128).split(' ');
    const { page } = party;
    await openWalletPicker(page);
    await page.getByRole('banner').getByRole('button', { name: 'Add Wallet', exact: true }).click();
    await page.getByRole('button', { name: 'Import Wallet', exact: true }).click();
    await page.getByRole('textbox', { name: /^Recovery phrase/ }).fill(words.join(' '));
    await page.getByLabel('Wallet name', { exact: true }).fill(state.importedWallet);
    await page.getByLabel('Password', { exact: true }).fill(DEFAULT_PASSWORD);
    await page.getByLabel(/^Confirm( password)?$/).fill(DEFAULT_PASSWORD);
    await main(page).getByRole('button', { name: 'Import', exact: true }).click();
    // A phrase with no history asks which wallet made it; answer it, then the donation notice follows.
    const source = page.getByRole('button', { name: 'Another wallet', exact: true });
    if (await source.waitFor({ state: 'visible', timeout: 30_000 }).then(() => true, () => false)) await source.click();
    await acknowledgeImportNotice(page, 'off');
    await openWalletPicker(party.page);
    await expect(main(party.page).getByText(state.importedWallet, { exact: true })).toBeVisible();
    await switchToWallet(party.page, state.renamedWallet);
    await expectNoConfirm(party.page);
});

async function importLegacyWallet(page) {
    const offset = Math.floor(Math.random() * (COUNTERWALLET_WORDLIST.length - 12));
    const words = COUNTERWALLET_WORDLIST.slice(offset, offset + 12);
    await openWalletPicker(page);
    await page.getByRole('banner').getByRole('button', { name: 'Add Wallet', exact: true }).click();
    await page.getByRole('button', { name: 'Import Wallet', exact: true }).click();
    await main(page).getByRole('button', { name: /^Wallet type:/ }).click();
    await page.getByRole('option', { name: /FreeWallet \/ PartyWallet/ }).first().click();
    await page.getByRole('textbox', { name: /^Recovery phrase/ }).fill(words.join(' '));
    await page.getByLabel('Wallet name', { exact: true }).fill(state.legacyWallet);
    await page.getByLabel('Password', { exact: true }).fill(DEFAULT_PASSWORD);
    await page.getByLabel(/^Confirm( password)?$/).fill(DEFAULT_PASSWORD);
    await main(page).getByRole('button', { name: 'Import', exact: true }).click();
    await acknowledgeImportNotice(page, 'off');
    await switchToWallet(page, state.legacyWallet);
}

async function openMigration(page) {
    await openWalletDetails(page, state.legacyWallet);
    await main(page).getByRole('button', { name: /Upgrade recovery/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Upgrade Wallet' })).toBeVisible();
}

test('migrate-bip39 counterparty: refuses missing new-wallet passwords without confirmation', async ({ party }) => {
    await importLegacyWallet(party.page);
    await openMigration(party.page);
    await main(party.page).getByRole('button', { name: 'Generate Recovery Phrase', exact: true }).click();
    await expect(main(party.page)).toContainText('Enter and confirm a password.');
    await expectNoConfirm(party.page);
});

test('migrate-bip39 counterparty: creates and verifies a BIP39 replacement wallet', async ({ party }) => {
    const { page } = party;
    await openMigration(page);
    await page.getByLabel('New wallet name', { exact: true }).fill(`PW Migrated ${chain.randomAssetName('').slice(0, 6)}`);
    await page.getByLabel('Password', { exact: true }).fill(DEFAULT_PASSWORD);
    await page.getByLabel(/^Confirm( password)?$/).fill(DEFAULT_PASSWORD);
    await main(page).getByRole('button', { name: 'Generate Recovery Phrase', exact: true }).click();
    const words = await readRecoveryPhrase(page);
    await page.getByRole('checkbox', { name: /written down|saved/i }).check();
    await main(page).getByRole('button', { name: 'Verify Recovery Phrase', exact: true }).click();
    for (let position = 1; position <= words.length; position += 1) {
        const field = page.getByRole('textbox', { name: `Word ${position}`, exact: true });
        if (await field.count()) await field.fill(words[position - 1]);
    }
    await main(page).getByRole('button', { name: 'Create New Wallet', exact: true }).click();
    await expect(page.getByText('New wallet ready', { exact: true })).toBeVisible({ timeout: 120_000 });
    await expectNoConfirm(page);
});
