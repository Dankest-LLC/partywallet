// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Prove a production build brands Welcome and keeps demo mode off real APIs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';

// Write evidence under the repo's tmp/, whatever directory Playwright runs from.
const OUT = path.resolve(process.env.PW_OUT || fileURLToPath(new URL('../../../../tmp/party-e2e/evidence', import.meta.url)));
const COUNTERPARTY_API_HOSTS = new Set([
    'api.counterparty.io',
    'cp20-api.tokenscan.io',
]);
const DOGEPARTY_API_HOSTS = new Set([
    'api.dogeparty.net',
    'api1.dogeparty.net',
    'public.tokenscan.io',
]);

function hostname(url) {
    try {
        return new URL(url).hostname.toLowerCase();
    } catch {
        return '';
    }
}

async function snap(page, name) {
    fs.mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
    fs.writeFileSync(path.join(OUT, `${name}.txt`), await page.locator('body').innerText());
}

async function acceptLicense(page) {
    const agree = page.getByRole('checkbox', { name: /agree to these terms/i });
    if (await agree.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false)) {
        await snap(page, 'onboarding-00-license');
        await agree.check();
        await page.getByRole('button', { name: 'Accept and Continue' }).click();
    }
}

async function reachWelcome(page) {
    const skip = page.getByRole('button', { name: 'Skip' });
    const demo = page.getByRole('button', { name: /^Try Demo$/i });
    await skip.or(demo).first().waitFor({ state: 'visible', timeout: 60_000 });
    if (await skip.isVisible()) await skip.click();
    await demo.waitFor({ state: 'visible', timeout: 15_000 });
    return demo;
}

test('PartyWallet welcome enters an isolated demo wallet', async ({ page }) => {
    const requests = [];
    const consoleMessages = [];
    fs.mkdirSync(OUT, { recursive: true });
    // Record what each request carries: a health check is fine, an address or balance read is a leak.
    const carries = [];
    page.on('request', (req) => {
        requests.push(req.url());
        carries.push({ url: req.url(), body: req.postData() || '' });
    });
    page.on('console', (msg) => {
        const line = `${msg.type()} ${msg.text()}`;
        consoleMessages.push(line);
        fs.appendFileSync(path.join(OUT, 'onboarding-console.log'), line + '\n');
    });

    await page.goto('/');
    await acceptLicense(page);
    const demo = await reachWelcome(page);
    await snap(page, 'onboarding-01-welcome');

    const heading = page.getByRole('heading', { name: 'PartyWallet', exact: true });
    await expect(heading, 'Welcome heading named PartyWallet was not visible').toBeVisible();
    // A screen-reader-only heading passes toBeVisible, so require a rendered size too.
    const box = await heading.boundingBox();
    expect(box && box.height >= 16 && box.width >= 60, 'Welcome heading PartyWallet is not shown on screen (screen-reader only)').toBe(true);

    await demo.click();
    const demoError = page.getByText(/Could not start demo mode/i).first();
    const bitcoinRows = page.locator('[data-balance-key^="bitcoin-mainnet:"]');
    const dogecoinRows = page.locator('[data-balance-key^="dogecoin-mainnet:"]');
    await bitcoinRows.first().or(demoError).first().waitFor({ state: 'visible', timeout: 120_000 });
    await page.waitForTimeout(5_000);
    await snap(page, 'onboarding-02-demo-home');

    const xchainHits = requests.filter((url) => /(^|\.)xchain\.io$/i.test(hostname(url)));
    const readsWallet = ({ url, body }) => /\/(addresses|balances|utxos)\b|[?&]address(es)?=/i.test(url) || /"(address|addresses|filters)"/.test(body);
    const counterpartyHits = carries.filter((r) => COUNTERPARTY_API_HOSTS.has(hostname(r.url)) && readsWallet(r)).map((r) => r.url);
    const dogepartyHits = carries.filter((r) => DOGEPARTY_API_HOSTS.has(hostname(r.url)) && readsWallet(r)).map((r) => r.url);
    fs.writeFileSync(path.join(OUT, 'onboarding-result.json'), JSON.stringify({
        requests,
        consoleMessages,
        xchainHits,
        counterpartyHits,
        dogepartyHits,
    }, null, 2));

    await expect(demoError, 'Demo mode displayed "Could not start demo mode"').toHaveCount(0);
    await expect(bitcoinRows.first(), 'Demo Home did not render a Bitcoin balance row').toBeVisible();
    await expect(dogecoinRows.first(), 'Demo Home did not render a Dogecoin balance row').toBeVisible();
    expect(xchainHits, 'Demo mode requested an xchain.io host').toEqual([]);
    expect(counterpartyHits, 'Demo mode read wallet data from a Counterparty API').toEqual([]);
    expect(dogepartyHits, 'Demo mode read wallet data from a Dogeparty API').toEqual([]);
});
