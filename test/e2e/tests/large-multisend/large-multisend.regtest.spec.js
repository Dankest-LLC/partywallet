// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license is available from Dankest, LLC.

import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { HDKey } from '@scure/bip32';
import { mnemonicToSeedSync } from '@scure/bip39';
import bitcoin from 'bitcoinjs-lib';

import { generateBip39Mnemonic } from '../../../../packages/core/src/crypto/mnemonic.js';
import { defaultRegistry } from '../../../../packages/core/src/registry/index.js';
import {
    acknowledgeImportNotice,
    dismissIntroCarousel,
    expect,
    openPaletteCommand,
    openedWalletHome,
    test,
} from '../../fixtures/wallet.js';
import {
    approveConfirm,
    fundAddress,
    mintXchain,
    readReceiveAddress,
    REGTEST_CHAIN_ID,
    selectPickerAsset,
    switchToRegtest,
    unlockAfterReload,
    waitForTokenBalance,
} from '../../fixtures/regtest.js';
import { GAS_ISSUE } from '../../fixtures/gasToken.js';

const WALLET_UNLOCK = ['large-list-regtest', 'pass', 'word'].join('-');
const ROW_COUNT = 2_000;
const FUNDING_BTC = 1;
const MINT_XCHAIN = 300_000;
const PROOF_MODULE = '../../../../tools/regtest/largeMultiSendProof.mjs';
const REGTEST_NETWORK = {
    bech32: 'bcrt',
    bip32: { public: 0x043587cf, private: 0x04358394 },
    pubKeyHash: 0x6f,
    scriptHash: 0xc4,
    wif: 0xef,
};

function fundedImport() {
    const mnemonic = generateBip39Mnemonic(128);
    const seed = mnemonicToSeedSync(mnemonic);
    const derivationPath = defaultRegistry().derivationPathFor(
        'bitcoin-regtest', 'p2wpkh', 0, 0, 0,
    );
    const child = HDKey.fromMasterSeed(seed).derive(derivationPath);
    const address = bitcoin.payments.p2wpkh({
        pubkey: Buffer.from(child.publicKey),
        network: REGTEST_NETWORK,
    }).address;
    seed.fill(0);
    if (!address) throw new Error('the funded import produced no regtest address');
    return { mnemonic, address };
}

async function importWallet(page, mnemonic) {
    await page.goto('/');
    await dismissIntroCarousel(page);
    await page.getByRole('button', { name: 'Import wallet' }).click();
    await page.getByLabel('Recovery phrase', { exact: true }).fill(mnemonic);
    await page.getByLabel('Wallet name', { exact: true }).fill('Large list proof');
    await page.getByLabel('Password', { exact: true }).fill(WALLET_UNLOCK);
    await page.getByLabel(/^Confirm( password)?$/).fill(WALLET_UNLOCK);
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await acknowledgeImportNotice(page, 'off');
    await expect(openedWalletHome(page), 'the funded wallet import did not unlock')
        .toBeVisible({ timeout: 180_000 });
}

function proofFunction(module, names, pattern) {
    for (const name of names) {
        if (typeof module[name] === 'function') return module[name];
    }
    const match = Object.entries(module)
        .find(([name, value]) => typeof value === 'function' && pattern.test(name));
    if (match) return match[1];
    throw new Error(`the proof tool exposes none of: ${names.join(', ')}`);
}

async function proofApi() {
    const module = await import(PROOF_MODULE);
    return {
        generate: proofFunction(
            module,
            ['generateRecipientRows', 'generateRecipients', 'generateProofRows'],
            /generate.*(?:recipient|row|csv)/i,
        ),
        reconcile: proofFunction(
            module,
            ['reconcileRecipients', 'reconcileCredits', 'reconcileProof'],
            /reconcile/i,
        ),
    };
}

function proofOptions(report) {
    return {
        network: 'regtest',
        rows: ROW_COUNT,
        chain: 'BTC',
        report,
        argv: [
            '--network', 'regtest',
            '--rows', String(ROW_COUNT),
            '--chain', 'BTC',
            '--report', report,
        ],
    };
}

async function generatedCsv(generate, options) {
    const generated = await generate(options);
    if (typeof generated === 'string') return generated;
    if (typeof generated?.csv === 'string') return generated.csv;
    if (typeof generated?.csvText === 'string') return generated.csvText;
    if (typeof generated?.csvPath === 'string') return readFile(generated.csvPath, 'utf8');
    const rows = Array.isArray(generated) ? generated : generated?.rows;
    if (Array.isArray(rows)) {
        return `address,amount\n${rows.map((row) => `${row.address},${row.amount}`).join('\n')}\n`;
    }
    throw new Error('the proof generator returned neither CSV text, a CSV path, nor recipient rows');
}

function plantDuplicate(csv) {
    const lines = csv.trim().split(/\r?\n/);
    const first = /^address\s*,/i.test(lines[0]) ? 1 : 0;
    const fields = lines[first]?.split(',');
    if (fields?.length !== 2) {
        throw new Error('the proof generator did not produce the two-column address,amount CSV');
    }
    return `${lines.join('\n')}\n${lines[first]}\n`;
}

async function openLargeList(page) {
    await openPaletteCommand(page, 'large send', {
        option: /^(?:Send (?:a )?list|Large.*send)\b/i,
    });
    await expect(page.getByRole('main').getByRole('heading', { name: /send.*list|large.*send/i }))
        .toBeVisible({ timeout: 30_000 });
}

async function chooseXchain(page) {
    const main = page.getByRole('main');
    const trigger = main.getByRole('button', { name: /^(?:Token|Asset):/ }).first();
    await expect(trigger, 'the large-list view has no token picker').toBeVisible();
    await trigger.click();
    await selectPickerAsset(page, 'XCHAIN');
}

async function reportText(report, result) {
    const written = await readFile(report, 'utf8').catch(() => '');
    return written || result?.report || result?.reportText || '';
}

test.describe('large multi-send on regtest', () => {
    test.use({ actionTimeout: 60_000 });
    test.setTimeout(1_800_000);

    test('2,000 generated rows merge, resume, and credit every recipient once', async ({ page }) => {
        expect(REGTEST_CHAIN_ID, '--chain BTC requires the Bitcoin regtest venue')
            .toBe('bitcoin-regtest');

        const reportDir = path.resolve('tmp', 'large-multisend');
        const report = path.join(reportDir, `large-multisend-regtest-${process.pid}.md`);
        await mkdir(reportDir, { recursive: true });
        const api = await proofApi();
        const options = proofOptions(report);
        const csv = plantDuplicate(await generatedCsv(api.generate, options));
        const wallet = fundedImport();
        let sender;

        await test.step('import a funded wallet and mint the list balance', async () => {
            await fundAddress(wallet.address, FUNDING_BTC);
            await importWallet(page, wallet.mnemonic);
            await switchToRegtest(page, WALLET_UNLOCK);
            sender = await readReceiveAddress(page);
            expect(sender, 'the imported wallet opened a different funded address')
                .toBe(wallet.address);
            for (
                let minted = Number(GAS_ISSUE.MAX_MINT);
                minted <= MINT_XCHAIN;
                minted += Number(GAS_ISSUE.MAX_MINT)
            ) {
                await mintXchain(page, GAS_ISSUE.MAX_MINT);
                await waitForTokenBalance(sender, 'XCHAIN', minted);
            }
            await waitForTokenBalance(sender, 'XCHAIN', MINT_XCHAIN);
            await page.reload();
            await unlockAfterReload(page, WALLET_UNLOCK);
        });

        await test.step('upload 2,000 generated rows and merge the planted duplicate', async () => {
            await openLargeList(page);
            await chooseXchain(page);
            await page.locator('input[type="file"]').setInputFiles({
                name: 'large-multisend.csv',
                mimeType: 'text/csv',
                buffer: Buffer.from(csv),
            });

            const main = page.getByRole('main');
            await expect(main).toContainText('2,001', { timeout: 30_000 });
            const merge = main.getByRole('button', { name: 'Merge duplicates', exact: true });
            await expect(merge).toBeEnabled();
            await merge.click();
            await expect(main).toContainText('2,000');
            await expect(async () => {
                expect(await merge.count() === 0 || await merge.isDisabled()).toBe(true);
            }).toPass({ timeout: 15_000 });
            await main.getByRole('button', { name: 'Continue', exact: true }).click();
        });

        await test.step('approve once and reload while the job is running', async () => {
            const confirm = page.getByTestId('confirm-modal');
            await expect(confirm).toBeVisible({ timeout: 120_000 });
            await expect(confirm).toContainText('2,000');
            await approveConfirm(page, 'the 2,000-recipient send list');
            await page.reload();
            await unlockAfterReload(page, WALLET_UNLOCK);
        });

        await test.step('resume from the banner without another confirmation', async () => {
            const main = page.getByRole('main');
            const resume = main.getByRole('button', { name: /^Resume\b/i }).first();
            await expect(resume, 'the interrupted job has no resume banner')
                .toBeVisible({ timeout: 60_000 });
            await resume.click();
            await expect(page.getByTestId('confirm-modal')).toHaveCount(0);
            await expect(main.getByRole('heading', { name: /(?:send|list).*(?:complete|sent)|complete/i }).first())
                .toBeVisible({ timeout: 1_200_000 });
        });

        await test.step('the proof reconcile reports every generated recipient credited once', async () => {
            const txids = await page.getByRole('main').locator('a[href*="tx"]')
                .evaluateAll((links) => links.map((link) => (
                    link.href.match(/[0-9a-f]{64}/i)?.[0] || link.textContent?.trim()
                )).filter(Boolean));
            const result = await api.reconcile({
                ...options,
                csv,
                sender,
                tick: 'XCHAIN',
                txids,
            });
            const text = await reportText(report, result);
            if (text) {
                expect(text).toContain('large multisend regtest: PASS');
                expect(text).toContain(`recipients=${ROW_COUNT} credited_once=${ROW_COUNT}`);
            } else {
                expect(result?.recipients ?? result?.recipientCount).toBe(ROW_COUNT);
                expect(result?.credited_once ?? result?.creditedOnce).toBe(ROW_COUNT);
                expect(result?.failures ?? []).toHaveLength(0);
            }
        });
    });
});
