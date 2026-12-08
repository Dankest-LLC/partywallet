// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// UI steps of the regtest form suite: onboarding to regtest, Servers rows, key import,
// network and asset pickers, and the confirm screen.
import { expect } from '@playwright/test';
import { DEFAULT_PASSWORD, createWallet, unlockedAnyScreen } from '../fixtures/wallet.js';
import * as chain from './chain.js';

export const COIN_NAME = Object.freeze({ bitcoin: 'Bitcoin', dogecoin: 'Dogecoin' });

/** Unlock the wallet when its lock screen is showing (a network switch or a saved server reloads it). */
export async function unlockIfLocked(page, { waitMs = 10_000 } = {}) {
    const button = page.getByRole('button', { name: 'Unlock Wallet' });
    const deadline = Date.now() + waitMs;
    while (Date.now() < deadline) {
        if (await button.isVisible().catch(() => false)) break;
        if (await unlockedAnyScreen(page).isVisible().catch(() => false)) return 'open';
        await page.waitForTimeout(250);
    }
    if (!(await button.isVisible().catch(() => false))) return 'open';
    await page.getByLabel('Password', { exact: true }).fill(DEFAULT_PASSWORD);
    await button.click();
    await expect(unlockedAnyScreen(page)).toBeVisible({ timeout: 120_000 });
    return 'unlocked';
}

/** Open an item of the wallet menu. */
export async function openMenuItem(page, name) {
    await page.getByRole('button', { name: /menu/i }).last().click();
    await page.getByRole('dialog').getByText(name, { exact: true }).first().click();
}

/** Return to the Settings list from wherever Settings is. */
export async function settingsRoot(page) {
    for (let i = 0; i < 4; i += 1) {
        const back = page.getByRole('button', { name: /^Back to (settings|previous screen)$/ }).filter({ visible: true }).first();
        if (!(await back.isVisible().catch(() => false))) break;
        await back.click();
    }
    const root = page.getByRole('button', { name: /^Network and Fees\b/ });
    if (!(await root.isVisible().catch(() => false))) await openMenuItem(page, 'Settings');
    await expect(root).toBeVisible();
}

/** Accept the license, create a wallet, turn on developer mode and switch to Regtest. */
export async function onboardToRegtest(page, { walletName }) {
    await page.goto('/');
    const agree = page.getByRole('checkbox', { name: /agree to these terms/i });
    await agree.waitFor({ timeout: 60_000 });
    await agree.check();
    await page.getByRole('button', { name: 'Accept and Continue' }).click();
    await createWallet(page, { name: walletName, waitForBalances: false, navigate: false });
    await openMenuItem(page, 'Settings');
    await page.getByRole('button', { name: /^Advanced\b/ }).click();
    const dev = page.getByRole('switch', { name: 'Developer mode', exact: true });
    await dev.click();
    await expect(dev).toBeChecked();
    await page.getByRole('button', { name: 'Back to settings', exact: true }).filter({ visible: true }).first().click();
    await page.getByRole('button', { name: /^Network and Fees\b/ }).click();
    await page.getByRole('button', { name: /^Network\s*(?:Mainnet|Testnet|Regtest|-)$/ }).click();
    await page.getByRole('button', { name: 'Select Regtest', exact: true }).click();
    const reloaded = page.waitForEvent('load', { timeout: 120_000 });
    await page.getByRole('dialog', { name: 'Switch to Regtest?' }).getByRole('button', { name: 'Switch network', exact: true }).click();
    await reloaded;
    await unlockIfLocked(page, { waitMs: 120_000 });
}

async function openServer(page, rowName) {
    await settingsRoot(page);
    await page.getByRole('button', { name: /^Network and Fees\b/ }).click();
    await page.getByRole('button', { name: /^Servers\b/ }).first().click();
    await page.getByRole('button', { name: new RegExp(`^${rowName}\\b`) }).first().click();
}

/** Point the Bitcoin and Dogecoin regtest Servers rows at the CORS shim. */
export async function pointServersAtShim(page, rows) {
    await openServer(page, 'Bitcoin · regtest');
    const main = page.getByRole('main');
    await main.getByRole('textbox').first().fill(rows.counterparty);
    await page.getByRole('button', { name: 'Save server', exact: true }).click();
    await page.waitForTimeout(1500);
    await unlockIfLocked(page);

    await openServer(page, 'Dogecoin · regtest');
    await main.getByRole('textbox', { name: 'Dogeparty API server' }).fill(rows.dogeparty);
    await main.getByRole('textbox', { name: 'Dogecoin node for broadcasts' }).fill(rows.dogecoinNode);
    await page.getByRole('button', { name: 'Save server', exact: true }).click();
    await page.waitForTimeout(1500);
    await unlockIfLocked(page);
}

async function openAddresses(page) {
    await settingsRoot(page);
    await page.getByRole('button', { name: /^Wallets\b/ }).first().click();
    await page.getByRole('button', { name: /^My Addresses\b/ }).first().click();
}

/** Import a WIF on a regtest network through Settings, Wallets, My Addresses. */
export async function importKey(page, { coin, wif, addressType }) {
    await openAddresses(page);
    await page.getByTestId('address-add-menu').click();
    await page.getByRole('menuitem', { name: 'Import Address' }).click();
    const main = page.getByRole('main');
    await main.getByRole('button', { name: /^Network: / }).first().click();
    await page.getByRole('dialog', { name: 'Network' })
        .getByRole('button', { name: new RegExp(`^Select ${COIN_NAME[coin]} regtest`) }).first().click();
    if (addressType) {
        await expect(main.getByRole('combobox', { name: 'Address type' })).toContainText(addressType);
    }
    await main.getByRole('checkbox', { name: /backed up by my recovery phrase/ }).check();
    const field = page.locator('#wif-private-key');
    await field.fill(wif);
    await main.getByRole('button', { name: 'Import', exact: true }).click();
    // The form closes on success; on refusal clear the key before failing so it is not in a screenshot.
    try {
        await expect(field).toBeHidden({ timeout: 60_000 });
    } catch (err) {
        await field.fill('').catch(() => {});
        throw new Error(`importing the ${coin} key was refused: ${(await main.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 400)}`);
    }
}

/** Make an imported address the active one for its chain. */
export async function makeAddressActive(page, address) {
    await openAddresses(page);
    await page.getByRole('button', { name: `View address ${address}` }).first().click();
    const actions = page.getByRole('list', { name: 'Actions', exact: true });
    await expect(actions).toBeVisible({ timeout: 30_000 });
    const setActive = actions.getByRole('button', { name: 'Set active' });
    if (await setActive.count() > 0) {
        await setActive.click();
        await expect(actions).toBeHidden({ timeout: 30_000 });
    }
}

/** Open a primary-navigation section (Home, Send, ...). */
export async function gotoSection(page, name) {
    await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('button', { name, exact: true }).click();
}

/** Pick the form's network (Bitcoin or Dogecoin regtest). */
export async function chooseNetwork(page, coin) {
    const main = page.getByRole('main');
    const name = COIN_NAME[coin];
    const net = main.getByRole('button', { name: /^Network:/ }).first();
    const from = main.getByRole('button', { name: /^(?:From|Signing with)\b/ }).first();
    await expect(net.or(from).first()).toBeVisible({ timeout: 60_000 });
    if (!(await net.isVisible())) await from.click();
    await expect(net).toBeVisible();
    if (!new RegExp(name).test((await net.getAttribute('aria-label')) || '')) {
        await net.click();
        await page.getByRole('dialog', { name: 'Network' })
            .getByRole('button', { name: new RegExp(`^Select ${name} regtest`) }).first().click();
        await expect(net).toHaveAttribute('aria-label', new RegExp(name), { timeout: 15_000 });
    }
}

/** Pick the form's From address through its source picker. */
export async function chooseFrom(page, address) {
    const main = page.getByRole('main');
    const box = main.getByRole('textbox', { name: 'From address' });
    await expect(box).toBeVisible();
    if ((await box.inputValue()) === address) return;
    await main.getByRole('button', { name: 'Choose source address' }).click();
    // The picker opens as a full "From Address" page here, not a dialog; accept either.
    await page.getByRole('dialog').or(main).getByRole('button', { name: new RegExp(address) }).first().click();
    await expect(box).toHaveValue(address);
}

/**
 * Open a primary-navigation form signing from one address: open the section, pick the
 * network, then pick the address at once (a network switch selects the wallet's own
 * derived address, and an empty source replaces the whole form with an empty state).
 */
export async function openFormAs(page, section, { coin, address, onEmptyState = () => {} }) {
    const main = page.getByRole('main');
    // Leave a result screen first; reselecting its own section keeps the result showing.
    const done = main.getByRole('button', { name: 'Done', exact: true });
    if (await done.isVisible().catch(() => false)) await done.click();
    const controls = main.getByRole('button', { name: /^(?:Network:|From\b|Signing with\b)/ }).first();
    const empty = main.getByRole('heading', { name: 'Nothing to send yet' });
    // A network switch inside the form selects an unfunded derived address, and its late
    // balance read can swap the form for the "Nothing to send yet" picker even after the
    // funded address is chosen. The picker hides the network and address controls, so
    // recover by making the address active in Settings, then by reloading.
    for (let attempt = 1; attempt <= 3; attempt += 1) {
        await gotoSection(page, section);
        await expect(controls.or(empty).first()).toBeVisible({ timeout: 60_000 });
        if (await controls.isVisible()) {
            await chooseNetwork(page, coin);
            await chooseFrom(page, address);
            await page.waitForTimeout(3000);
            if (await controls.isVisible() && !(await empty.isVisible())) {
                await expect(main.getByRole('textbox', { name: 'From address' })).toHaveValue(address);
                return;
            }
        }
        if (attempt === 3) break;
        onEmptyState(attempt);
        if (attempt === 1) await makeAddressActive(page, address);
        else { await page.reload(); await unlockIfLocked(page, { waitMs: 60_000 }); }
    }
    throw new Error(`${section} stayed on "Nothing to send yet" for ${address} after three attempts`);
}

/** Pick an asset in a form's asset picker (label regex names the picker button). */
export async function chooseAsset(page, { coin, asset, label = /^Asset: / }) {
    const main = page.getByRole('main');
    const findHero = () => main.getByRole('button', { name: label }).first();
    let hero = findHero();
    await expect(hero).toBeVisible({ timeout: 60_000 });
    const want = new RegExp(`^${label.source.replace(/^\^/, '')}${asset} on `);
    if (want.test((await hero.getAttribute('aria-label')) || '')) return;
    await hero.click();
    const shown = asset === 'BTC' ? 'Bitcoin' : asset === 'DOGE' ? 'Dogecoin' : asset;
    const findWanted = () => page.getByRole('button', { name: new RegExp(`^Select ${shown} on ${COIN_NAME[coin]},`) }).first();
    if (coin !== 'dogecoin') {
        await findWanted().click();
        await expect(hero).toHaveAttribute('aria-label', want, { timeout: 15_000 });
        return;
    }
    let wanted = findWanted();
    if (await wanted.waitFor({ state: 'visible', timeout: 20_000 }).then(() => true, () => false)) {
        await wanted.click();
        await expect(hero).toHaveAttribute('aria-label', want, { timeout: 15_000 });
        return;
    }
    for (let attempt = 1; attempt <= 3; attempt += 1) {
        console.log(`[party-regtest] PW-072: Dogecoin rows missing from the picker, waiting for Dogeparty and reloading (attempt ${attempt} of 3)`);
        await page.keyboard.press('Escape');
        await chain.waitDogepartyHealthy();
        await page.reload();
        await unlockIfLocked(page, { waitMs: 60_000 });
        hero = findHero();
        await expect(hero).toBeVisible({ timeout: 60_000 });
        await hero.click();
        wanted = findWanted();
        if (await wanted.waitFor({ state: 'visible', timeout: 20_000 }).then(() => true, () => false)) {
            await wanted.click();
            await expect(hero).toHaveAttribute('aria-label', want, { timeout: 15_000 });
            return;
        }
    }
    throw new Error(`PW-072: ${asset} was missing from the Dogecoin asset picker after three recovery attempts`);
}

/**
 * Drive the confirm screen: fill the password when asked and press Approve until it is taken.
 * Returns the confirm screen's text as shown before approval.
 */
export async function approveConfirm(page, { timeoutMs = 180_000 } = {}) {
    const modal = page.getByTestId('confirm-modal');
    await expect(modal).toBeVisible({ timeout: 120_000 });
    const approve = page.getByTestId('confirm-approve');
    await expect(page.getByTestId('confirm-checking')).toHaveCount(0, { timeout: 120_000 });
    const text = (await modal.innerText()).replace(/\s+/g, ' ');
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        const pw = modal.getByLabel(/password/i);
        if (await pw.count() > 0 && await pw.first().isVisible().catch(() => false)) await pw.first().fill(DEFAULT_PASSWORD);
        if (!(await approve.isVisible().catch(() => false))) return text;
        if (await approve.isEnabled().catch(() => false)) {
            await approve.click();
            await expect(approve).toBeHidden({ timeout: 60_000 }).catch(() => {});
            if (!(await approve.isVisible().catch(() => false))) return text;
        }
        await page.waitForTimeout(1000);
    }
    const notice = await page.getByTestId('confirm-error').or(page.getByTestId('confirm-notice'))
        .or(page.getByTestId('confirm-blocked')).first().innerText().catch(() => '');
    throw new Error(`Approve was not taken within ${timeoutMs} ms${notice ? `: ${notice}` : ''}`);
}
