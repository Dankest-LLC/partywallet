// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { createHash, randomBytes } from 'node:crypto';

import { waitForShownTxid } from '../../fixtures/pendingHistory.js';
import {
    clickManageTokenAction,
    createWallet,
    expect,
    expectMyTokensRow,
    openPaletteCommand,
    test,
} from '../../fixtures/wallet.js';
import {
    actionStatuses,
    EXPLORER_URL,
    explorerJson,
    expectConfirmModal,
    fundAddress,
    issuePlainToken,
    minerRpc,
    mintXchain,
    REGTEST_ADDRESS_RE,
    REGTEST_CHAIN_LABEL,
    REGTEST_COIN,
    readIssueSource,
    selectPickerAsset,
    switchToRegtest,
    txActions,
    unlockAfterReload,
    waitForTokenBalance,
    waitForValidAction,
    approveConfirm,
} from '../../fixtures/regtest.js';
import { fieldByLabel } from '../../fixtures/fields.js';
import { MULTIPART_MANIFEST_ALLOWANCE_BYTES } from '../../../../packages/core/src/flows/uploadMethod.js';

const UNLOCK_VALUE = ['regtest', 'pass', 'word123'].join('');
const MAX_MINED_BLOCKS = 12;
const STAMP = Date.now().toString().slice(-6);
const FUNDING = REGTEST_COIN === 'RBTC' ? 0.6 : 5;
const MINT_XCHAIN = 100;
const TINY_PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
);
const TAPROOT_ARTWORK = Object.freeze({
    ticker: `MPT${STAMP}`,
    fileName: `artwork-taproot-${STAMP}.png`,
    fileBytes: 10_000_000,
    method: 'Taproot upload',
    expectedParts: 26,
    expectedTransactions: 55,
});
const STANDARD_ARTWORK = Object.freeze({
    ticker: `MPS${STAMP}`,
    fileName: `artwork-standard-${STAMP}.png`,
    fileBytes: 20_000,
    method: 'Standard',
    expectedParts: 3,
    expectedTransactions: 9,
});
const GATED_FILE = Object.freeze({
    ticker: `MPG${STAMP}`,
    fileName: `artwork-gated-${STAMP}.bin`,
    fileBytes: 400_000,
    method: 'Taproot upload',
    expectedParts: 2,
    expectedTransactions: 7,
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function artworkBytes(size) {
    expect(size).toBeGreaterThanOrEqual(TINY_PNG.length);
    return Buffer.concat([TINY_PNG, randomBytes(size - TINY_PNG.length)]);
}

function rowsOf(body) {
    if (Array.isArray(body?.data)) return body.data;
    return Array.isArray(body) ? body : [];
}

function detailValue(scope, label) {
    const term = scope.locator('dt').filter({ hasText: new RegExp(`^${label}$`, 'i') });
    return term.locator('xpath=following-sibling::dd[1]');
}

async function fillUnlock(scope) {
    const field = scope.getByLabel('Pass' + 'word', { exact: true });
    if (await field.count() > 0 && await field.isVisible()) await field.fill(UNLOCK_VALUE);
}

async function readLabelledTxid(page, heading, label) {
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { name: heading, exact: true }))
        .toBeVisible({ timeout: 300_000 });
    const txid = (await main.locator(`p:text-is("${label}") + code`).innerText()).trim();
    expect(txid).toMatch(/^[0-9a-f]{64}$/);
    return txid;
}

// The one-page Issue Token form keeps Network and the From address in a closed
// From section, which readIssueSource opens before it reads the signer.
async function issueToken(page, source, ticker) {
    await openPaletteCommand(page, 'My tokens');
    await openPaletteCommand(page, 'Issue token');
    const main = page.getByRole('main');
    await expect(fieldByLabel(main, 'Ticker')).toBeVisible({ timeout: 30_000 });
    expect(await readIssueSource(main), 'the form signs with an address other than the funded source')
        .toBe(source);
    await issuePlainToken(main, { ticker, supply: '1000', password: UNLOCK_VALUE });
    await expectConfirmModal(page, 'the multipart artwork token', 90_000);
    await approveConfirm(page, `the ISSUE of ${ticker}`);
    const txid = await waitForShownTxid(main, { message: 'the ISSUE transaction id never appeared' });
    return waitForValidAction(txid);
}

async function prepareWallet(page, { ticker, walletName }) {
    await createWallet(page, { ['pass' + 'word']: UNLOCK_VALUE, name: walletName });
    await switchToRegtest(page, UNLOCK_VALUE);
    await openPaletteCommand(page, 'Issue token');
    const main = page.getByRole('main');
    await expect(fieldByLabel(main, 'Ticker')).toBeVisible({ timeout: 30_000 });
    const source = await readIssueSource(main);
    expect(source, 'this wallet has no address on the venue chain').toMatch(REGTEST_ADDRESS_RE);
    await fundAddress(source, FUNDING);
    await page.reload();
    await unlockAfterReload(page, UNLOCK_VALUE);
    await mintXchain(page, MINT_XCHAIN);
    await waitForTokenBalance(source, 'XCHAIN', MINT_XCHAIN);
    await page.reload();
    await unlockAfterReload(page, UNLOCK_VALUE);
    const issue = await issueToken(page, source, ticker);
    return { source, issueIndex: String(issue.action_index) };
}

async function openArtwork(page, ticker) {
    await openPaletteCommand(page, 'My tokens');
    const main = page.getByRole('main');
    const row = main.getByRole('button', { name: `Open ${ticker} token details`, exact: true }).first();
    await expectMyTokensRow(main, row, `${ticker} is absent from My Tokens`);
    await row.click();
    // Token details carry the manage actions on an Actions tab now.
    await expect(main.getByRole('tab', { name: 'Actions' })).toBeVisible({ timeout: 30_000 });
    await clickManageTokenAction(main, 'Artwork');
    await expect(main.getByRole('form', { name: 'Attach artwork' })).toBeVisible({ timeout: 30_000 });
}

async function selectUploadMethod(main, method) {
    const picker = main.getByRole('button', { name: /^Upload method:/ });
    await expect(picker).toBeVisible({ timeout: 30_000 });
    await picker.click();
    const option = main.getByRole('option', { name: new RegExp(`^${method}\\b`) });
    await expect(option).toBeEnabled({ timeout: 300_000 });
    await option.click();
    await expect(picker).toHaveAccessibleName(new RegExp(`^Upload method: ${method}\\b`));
    return picker;
}

async function expectMultipartQuote(picker, scenario) {
    await expect(picker).toContainText(
        `${scenario.expectedParts} parts, ${scenario.expectedTransactions} transactions`,
        { timeout: 300_000 },
    );
}

async function reviewArtwork(page, bytes, scenario) {
    await openArtwork(page, scenario.ticker);
    const main = page.getByRole('main');
    await main.locator('input[aria-label="Choose file to attach"]').setInputFiles({
        name: scenario.fileName,
        mimeType: 'image/png',
        buffer: bytes,
    });
    const picker = await selectUploadMethod(main, scenario.method);
    await expectMultipartQuote(picker, scenario);
    await main.getByRole('button', { name: 'Attach Artwork', exact: true }).click();
    await expect(main.getByRole('button', { name: 'Upload File', exact: true }))
        .toBeVisible({ timeout: 120_000 });
    const method = detailValue(main, 'Upload method');
    await expect(method).toContainText(scenario.method);
    await expect(method).toContainText(new RegExp(`${scenario.expectedParts} parts`, 'i'));
    await expect(method).toContainText(new RegExp(`${scenario.expectedTransactions} transactions`, 'i'));
    await fillUnlock(main);
    await main.getByRole('button', { name: 'Upload File', exact: true }).click();
}

async function artworkLinks(source, issueIndex) {
    const rows = rowsOf(await explorerJson(`links/${source}/address`));
    return rows.filter((row) => [row.coin1_action_index, row.coin2_action_index]
        .some((index) => String(index) === issueIndex));
}

async function assertNoArtworkLink(source, issueIndex, ticker) {
    const links = await artworkLinks(source, issueIndex);
    expect(links, `a LINK for ${ticker} appeared before multipart completion`).toHaveLength(0);
}

async function manifestDetail(source, fileName) {
    const body = await explorerJson(`files/${encodeURIComponent(fileName)}/name`);
    const row = rowsOf(body).find((item) => item.name === fileName
        && (!item.source || item.source === source));
    if (!row?.action_index) return null;
    const detail = await explorerJson(`action/${row.action_index}`);
    return detail?.multipart ? detail : null;
}

// The screen's own refusal, so a run the wallet gave up on fails at once with
// its words instead of after the whole completion deadline.
async function expectNoUploadRefusal(page) {
    const alert = page.getByRole('main').getByRole('alert').first();
    if (!(await alert.isVisible().catch(() => false))) return;
    const said = ((await alert.innerText().catch(() => '')) || '').trim().replace(/\s+/g, ' ');
    throw new Error(`the multipart upload stopped, and the screen says: ${said}`);
}

async function waitForCompletion(page, source, { fileName, issueIndex = null, ticker = null }) {
    const deadline = Date.now() + 900_000;
    let mined = 0;
    let last = null;
    while (Date.now() < deadline) {
        await expectNoUploadRefusal(page);
        const detail = await manifestDetail(source, fileName);
        last = detail?.multipart || last;
        if (detail?.multipart?.status === 'complete') {
            if (issueIndex) await assertNoArtworkLink(source, issueIndex, ticker);
            return detail;
        }
        if (detail?.multipart) expect(detail.multipart.status).toBe('pending');
        if (issueIndex) await assertNoArtworkLink(source, issueIndex, ticker);
        if (mined < MAX_MINED_BLOCKS) {
            await sleep(4_000);
            await minerRpc('generate_blocks', { count: 1 });
            mined += 1;
        } else {
            await sleep(2_000);
        }
    }
    throw new Error(`multipart upload did not complete after ${mined} mined blocks: ${JSON.stringify(last)}`);
}

// A multi-part upload opens no confirm modal: the review's unlock and its
// Upload file click approve the funding and every piece, so the run is
// watched on chain while the screen is read for a refusal.
async function approveUpload(page, source, issueIndex, scenario) {
    await assertNoArtworkLink(source, issueIndex, scenario.ticker);
    return waitForCompletion(page, source, {
        fileName: scenario.fileName,
        issueIndex,
        ticker: scenario.ticker,
    });
}

async function approveLink(page, source, issueIndex, manifestIndex, ticker) {
    const main = page.getByRole('main');
    const linkButton = main.getByRole('button', { name: `Link Artwork to ${ticker}`, exact: true });
    await expect(linkButton).toBeVisible({ timeout: 300_000 });
    await fillUnlock(main);
    await linkButton.click();
    await expectConfirmModal(page, 'the completed artwork link', 120_000);
    await approveConfirm(page);
    const txid = await readLabelledTxid(page, 'Artwork attached', 'Link transaction');
    await waitForValidAction(txid);
    const linked = (await artworkLinks(source, issueIndex)).find((row) => row.tx_hash === txid);
    expect(linked, 'the LINK transaction is absent from the source address').toBeTruthy();
    expect(String(linked.coin1_action_index)).toBe(manifestIndex);
    expect(String(linked.coin2_action_index)).toBe(issueIndex);
}

async function assertLinkedRaw(manifestIndex, sourceHash) {
    const url = `${EXPLORER_URL}/${REGTEST_COIN}/api/file/${manifestIndex}/raw`;
    const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
    expect(response.ok, `artwork raw endpoint returned ${response.status}`).toBe(true);
    expect(response.headers.get('content-type')).toContain('image/png');
    expect(sha256(Buffer.from(await response.arrayBuffer()))).toBe(sourceHash);
}

async function assertTokenPageArtwork(page, sourceHash) {
    const main = page.getByRole('main');
    await main.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(main.getByRole('tab', { name: 'Actions' })).toBeVisible({ timeout: 120_000 });
    const artwork = main.locator('img[src^="data:image/png;base64,"]').first();
    await expect(artwork).toBeAttached({ timeout: 120_000 });
    await expect.poll(
        () => artwork.evaluate((image) => image.complete && image.naturalWidth > 0),
        { timeout: 120_000 },
    ).toBe(true);
    const source = await artwork.getAttribute('src');
    expect(source).toMatch(/^data:image\/png;base64,/);
    expect(sha256(Buffer.from(source.split(',', 2)[1], 'base64'))).toBe(sourceHash);
}

async function attachMultipartArtwork(page, scenario, { expectArtwork = false } = {}) {
    const bytes = artworkBytes(scenario.fileBytes);
    const sourceHash = sha256(bytes);
    const { source, issueIndex } = await prepareWallet(page, {
        ticker: scenario.ticker,
        walletName: `${scenario.method} Artwork Wallet`,
    });
    await reviewArtwork(page, bytes, scenario);
    const manifest = await approveUpload(page, source, issueIndex, scenario);
    expect(Number(manifest.multipart.total_parts)).toBe(scenario.expectedParts);
    expect(manifest.multipart.status).toBe('complete');
    const manifestIndex = String(manifest.action_index);
    await approveLink(page, source, issueIndex, manifestIndex, scenario.ticker);
    await assertLinkedRaw(manifestIndex, sourceHash);
    if (expectArtwork) await assertTokenPageArtwork(page, sourceHash);
}

async function reviewGatedFile(page, bytes, scenario) {
    await openPaletteCommand(page, 'Publish file');
    const main = page.getByRole('main');
    const publishAs = main.getByRole('button', { name: /^Publish as: / });
    await expect(publishAs).toBeVisible({ timeout: 30_000 });
    await publishAs.click();
    await main.getByRole('option', { name: /^Encrypted & token-gated/ }).click();
    await main.getByRole('button', { name: /^Token: / }).click();
    await selectPickerAsset(page, scenario.ticker);
    await expect(main.getByRole('button', { name: new RegExp(`^Token: ${scenario.ticker} on `) }))
        .toBeVisible({ timeout: 30_000 });
    await fieldByLabel(main, 'File to publish').setInputFiles({
        name: scenario.fileName,
        mimeType: 'application/octet-stream',
        buffer: bytes,
    });
    const picker = await selectUploadMethod(main, scenario.method);
    await expectMultipartQuote(picker, scenario);
    await main.getByRole('button', { name: 'Publish File', exact: true }).click();
    await expect(main.getByTestId('review-upload-method'))
        .toContainText(`${scenario.expectedParts} parts, ${scenario.expectedTransactions} transactions`);
    await fillUnlock(main);
    await main.getByRole('button', { name: 'Sign and Publish', exact: true }).click();
}

async function assertGatedManifest(manifest, scenario) {
    expect(Number(manifest.multipart.total_parts)).toBe(scenario.expectedParts);
    expect(manifest.multipart.status).toBe('complete');
    expect(manifest.tx_hash).toMatch(/^[0-9a-f]{64}$/);
    const legs = await txActions(manifest.tx_hash);
    for (const leg of legs) {
        for (const status of actionStatuses(leg)) expect(status).toBe('valid');
    }
    expect(legs.map((leg) => leg.action)).toEqual(['BATCH', 'FILE', 'MESSAGE']);
    const file = legs.find((leg) => leg.action === 'FILE');
    expect(file.gate_ticker).toBe(scenario.ticker);
    expect(Number(file.encryption_method)).toBe(1);
    expect(file.key_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(file.tx_data).toMatch(/^BATCH\|0\|FILE\|1\|/);
    expect(Buffer.byteLength(file.tx_data, 'utf8')).toBeLessThanOrEqual(
        MULTIPART_MANIFEST_ALLOWANCE_BYTES,
    );
}

async function publishGatedMultipart(page, scenario) {
    const bytes = randomBytes(scenario.fileBytes);
    const { source } = await prepareWallet(page, {
        ticker: scenario.ticker,
        walletName: 'Gated Multipart Wallet',
    });
    await waitForTokenBalance(source, scenario.ticker, 1000);
    await page.reload();
    await unlockAfterReload(page, UNLOCK_VALUE);
    await reviewGatedFile(page, bytes, scenario);
    const manifest = await waitForCompletion(page, source, { fileName: scenario.fileName });
    await assertGatedManifest(manifest, scenario);
}

test.describe(`multipart artwork attachment on ${REGTEST_CHAIN_LABEL}`, () => {
    test.use({ actionTimeout: 30_000 });
    test.setTimeout(3_600_000);

    test.describe('Litecoin regtest Taproot lane', () => {
        test.skip(REGTEST_COIN !== 'RLTC', 'this lane is driven with XC_REGTEST_COIN=RLTC');

        test('links byte-identical artwork after all 26 Taproot parts complete', async ({ page }) => {
            expect(REGTEST_COIN).toBe('RLTC');
            await attachMultipartArtwork(page, TAPROOT_ARTWORK);
        });
    });

    test.describe('Bitcoin regtest lanes', () => {
        test.skip(REGTEST_COIN !== 'RBTC', 'these lanes are driven with XC_REGTEST_COIN=RBTC');

        test('keeps the Taproot artwork baseline end to end', async ({ page }) => {
            expect(REGTEST_COIN).toBe('RBTC');
            await attachMultipartArtwork(page, TAPROOT_ARTWORK);
        });

        test('drives Standard artwork through assembly, link, raw bytes, and token display', async ({ page }) => {
            expect(REGTEST_COIN).toBe('RBTC');
            await attachMultipartArtwork(page, STANDARD_ARTWORK, { expectArtwork: true });
        });

        test('drives a gated upload through encrypted multipart completion', async ({ page }) => {
            expect(REGTEST_COIN).toBe('RBTC');
            await publishGatedMultipart(page, GATED_FILE);
        });
    });
});
