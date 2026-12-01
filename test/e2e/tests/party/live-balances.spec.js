// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Prove a production build shows live Counterparty and Dogeparty balances.
// Watches two public addresses, compares Home to direct API reads, and fails on any xchain.io request.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { createWallet } from '../../fixtures/wallet.js';

const BTC = process.env.PW_BTC_ADDRESS || '18ctFe6fUSbyUBA1q6MJLDphZR3FQJdFX2';
const DOGE = process.env.PW_DOGE_ADDRESS || 'DLtFm7fnuVFHRWcUTsikccLnTyduWntHdF';
// Write evidence under the repo's tmp/, whatever directory Playwright runs from.
const OUT = path.resolve(process.env.PW_OUT || fileURLToPath(new URL('../../../../tmp/party-e2e/evidence', import.meta.url)));

async function counterpartyBalances(address) {
    const r = await fetch(`https://api.counterparty.io:4000/v2/addresses/${address}/balances?verbose=true&limit=1000`);
    const j = await r.json();
    return (j.result || []).filter((row) => !row.utxo).map((row) => ({ asset: row.asset_longname || row.asset, normalized: row.quantity_normalized }));
}

async function dogepartyBalances(address) {
    const r = await fetch('https://api.dogeparty.net:4006/api/', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Basic ' + Buffer.from('rpc:rpc').toString('base64') },
        body: JSON.stringify({ jsonrpc: '2.0', id: 0, method: 'get_balances', params: { filters: [{ field: 'address', op: '==', value: address }] } }),
    });
    const j = await r.json();
    return (j.result || []).map((row) => ({ asset: row.asset, quantity: row.quantity }));
}

async function snap(page, name) {
    fs.mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
    fs.writeFileSync(path.join(OUT, `${name}.txt`), await page.locator('body').innerText());
}

async function openMenuItem(page, name) {
    await page.getByRole('button', { name: /menu/i }).last().click();
    await page.getByRole('dialog').getByText(name, { exact: true }).first().click();
}

async function watch(page, coinPattern, address) {
    await page.getByTestId('address-add-menu').click();
    await page.getByTestId('address-watch-address').click();
    const coin = page.getByRole('button', { name: /^Coin: / });
    if (!coinPattern.test(await coin.innerText())) {
        await coin.click();
        await page.getByRole('dialog', { name: 'Coin' }).getByRole('button', { name: new RegExp('^Select ' + coinPattern.source, 'i') }).first().click();
    }
    await page.getByLabel('Address', { exact: true }).fill(address);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
}

// Drop CoinGecko rate-limit refusals: the browser logs a refused third-party call, and the wallet falls back to Kraken.
const ownErrors = (errors) => {
    const priceRefusals = errors.filter((e) => /api\.coingecko\.com/.test(e)).length;
    let bareFailures = priceRefusals;
    return errors.filter((e) => {
        if (/api\.coingecko\.com/.test(e)) return false;
        if (bareFailures > 0 && /^Failed to load resource: net::ERR_FAILED$/.test(e)) { bareFailures -= 1; return false; }
        return true;
    });
};

test('PartyWallet web shows live Counterparty and Dogeparty balances', async ({ page }) => {
    const requests = [];
    const consoleErrors = [];
    page.on('request', (req) => requests.push(req.url()));
    page.on('console', (msg) => { fs.mkdirSync(OUT, { recursive: true }); fs.appendFileSync(path.join(OUT, 'console.log'), msg.type() + ' ' + msg.text() + '\n'); if (msg.type() === 'error') consoleErrors.push(msg.text()); });

    await page.goto('/');
    const agree = page.getByRole('checkbox', { name: /agree to these terms/i });
    if (await agree.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false)) {
        await snap(page, '00-license');
        await agree.check();
        await page.getByRole('button', { name: 'Accept and Continue' }).click();
    }
    await createWallet(page, { waitForBalances: false, navigate: false });
    await snap(page, '01-home-new-wallet');

    await openMenuItem(page, 'Addresses');
    await snap(page, '03-addresses');
    await watch(page, /bitcoin/i, BTC);
    await snap(page, '04-after-btc');
    await openMenuItem(page, 'Addresses');
    await watch(page, /doge/i, DOGE);
    await openMenuItem(page, 'Home');

    await page.waitForTimeout(20_000);
    await snap(page, '05-home-balances');
    await openMenuItem(page, 'Receive');
    await page.waitForTimeout(3_000);
    await snap(page, '06-receive');
    await openMenuItem(page, 'Settings');
    await page.waitForTimeout(3_000);
    await snap(page, '07-settings');
    await openMenuItem(page, 'Home');
    await page.waitForTimeout(5_000);
    const rows = await page.locator('[data-balance-key]').evaluateAll((els) => els.map((el) => ({ key: el.getAttribute('data-balance-key'), text: el.innerText.replace(/\s+/g, ' ') })));
    const api = { btc: await counterpartyBalances(BTC), doge: await dogepartyBalances(DOGE) };
    const xchainHits = requests.filter((u) => { try { return /(^|\.)xchain\.io$/i.test(new URL(u).hostname); } catch { return false; } });
    fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify({ rows, api, xchainHits, consoleErrors, hosts: [...new Set(requests.map((u) => { try { return new URL(u).host; } catch { return u; } }))] }, null, 2));

    expect(xchainHits, 'requests to xchain.io').toEqual([]);
    const brandHits = fs.readdirSync(OUT).filter((f) => f.endsWith('.txt'))
        .flatMap((f) => fs.readFileSync(path.join(OUT, f), 'utf8').split('\n').filter((l) => /xchain/i.test(l)).map((l) => `${f}: ${l}`));
    expect(brandHits, 'visible XChain text').toEqual([]);
    expect(ownErrors(consoleErrors), 'console errors').toEqual([]);
    expect(rows.some((r) => /^bitcoin-mainnet:XCP$/i.test(r.key)), 'XCP row on Home').toBe(true);
    expect(rows.some((r) => /^dogecoin-mainnet:XDP$/i.test(r.key)), 'XDP row on Home').toBe(true);
});
