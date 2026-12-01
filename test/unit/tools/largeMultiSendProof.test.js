// @vitest-environment node
// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { spawn } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { buildTestnetTopUpRemoteCommand } from '../../../tools/regtest/largeMultiSendProof.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const DRIVE = path.join(ROOT, 'tools/regtest/largeMultiSendProof.mjs');

function run(args, env = {}) {
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [DRIVE, ...args], {
            cwd: ROOT,
            env: { ...process.env, ...env },
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        let output = '';
        child.stdout.on('data', (chunk) => { output += chunk; });
        child.stderr.on('data', (chunk) => { output += chunk; });
        child.on('error', reject);
        child.on('close', (code, signal) => resolve({ code, signal, output }));
    });
}

function runShell(command, env = {}) {
    return new Promise((resolve, reject) => {
        const child = spawn('sh', ['-c', command], {
            cwd: ROOT,
            env: { ...process.env, ...env },
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        let output = '';
        child.stdout.on('data', (chunk) => { output += chunk; });
        child.stderr.on('data', (chunk) => { output += chunk; });
        child.on('error', reject);
        child.on('close', (code, signal) => resolve({ code, signal, output }));
    });
}

async function installFakeTopUpCli(scratch) {
    const fakeCli = path.join(scratch, 'fake-bitcoin-cli.sh');
    await writeFile(fakeCli, `#!/bin/sh
if [ "$1" = getblockchaininfo ]; then
    printf '{"chain":"%s"}\\n' "\${TOPUP_CHAIN:-testnet4}"
elif [ "$1" = validateaddress ]; then
    printf '{"isvalid":%s}\\n' "\${TOPUP_VALID:-true}"
else
    node -e 'require("node:fs").writeFileSync(process.env.TOPUP_CAPTURE, JSON.stringify(process.argv.slice(1)))' -- "$@"
fi
`);
    await chmod(fakeCli, 0o700);
    return fakeCli;
}

describe('large multi-send proof drive', () => {
    it('preserves the remote sh -c script and positional argument boundaries', async () => {
        const scratchRoot = path.join(ROOT, 'tmp');
        await mkdir(scratchRoot, { recursive: true });
        const scratch = await mkdtemp(path.join(scratchRoot, 'large-multisend-topup-'));
        const fakeCli = await installFakeTopUpCli(scratch);
        const capture = path.join(scratch, 'capture.json');
        const address = `recipient 'quoted' $(exit 91)`;
        const amount = '0.00100000';
        const command = buildTestnetTopUpRemoteCommand({ address, amount, cli: fakeCli });
        const result = await runShell(command, { TOPUP_CAPTURE: capture });

        expect(result, result.output).toMatchObject({ code: 0, signal: null });
        expect(JSON.parse(await readFile(capture, 'utf8'))).toEqual([
            '-rpcwallet=testnet-distribution-stash', 'sendtoaddress', address, amount,
        ]);
    });

    it.each([
        { label: 'a non-testnet chain', chain: 'main', valid: 'true' },
        { label: 'an invalid destination', chain: 'testnet4', valid: 'false' },
    ])('blocks stash funding for $label', async ({ chain, valid }) => {
        const scratchRoot = path.join(ROOT, 'tmp');
        await mkdir(scratchRoot, { recursive: true });
        const scratch = await mkdtemp(path.join(scratchRoot, 'large-multisend-topup-guard-'));
        const fakeCli = await installFakeTopUpCli(scratch);
        const capture = path.join(scratch, 'capture.json');
        const command = buildTestnetTopUpRemoteCommand({
            address: 'recipient-address', amount: '0.00100000', cli: fakeCli,
        });
        const result = await runShell(command, {
            TOPUP_CAPTURE: capture, TOPUP_CHAIN: chain, TOPUP_VALID: valid,
        });

        expect(result.code).not.toBe(0);
        await expect(readFile(capture, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });
    });

    it('resumes 500 fake-SDK rows in a fresh process from only the store and CSV', async () => {
        const scratchRoot = path.join(ROOT, 'tmp');
        await mkdir(scratchRoot, { recursive: true });
        const scratch = await mkdtemp(path.join(scratchRoot, 'large-multisend-proof-'));
        const report = path.join(scratch, 'report.md');
        const result = await run([
            '--network', 'regtest',
            '--rows', '500',
            '--chain', 'BTC',
            '--interrupt-after', '1',
            '--report', report,
        ], { XCHAIN_LARGE_MULTISEND_FAKE_SDK: '1' });

        expect(result, result.output).toMatchObject({ code: 0, signal: null });
        const text = await readFile(report, 'utf8');
        expect(text).toContain('large multisend regtest: PASS');
        expect(text).toContain('recipients=500 credited_once=500');
        expect(text).toContain('resume_input=store,csv');
        expect(text).toContain('resume_plan_source=job_store');
        expect(text).toContain('resume_received_plan=false');
        expect(text).toContain('resumed_stored_signed=1');
        expect(text).toContain('batches=3');
        expect(text).toContain('resume_sign_calls=2');
        expect(text).toContain('interrupt_after=1');

        const preparePid = Number(text.match(/^prepare_pid=(\d+)$/m)?.[1]);
        const resumePid = Number(text.match(/^resume_pid=(\d+)$/m)?.[1]);
        expect(preparePid).toBeGreaterThan(0);
        expect(resumePid).toBeGreaterThan(0);
        expect(resumePid).not.toBe(preparePid);

        const store = JSON.parse(await readFile(report.replace(/\.[^./]+$/, '.store.json'), 'utf8'));
        const job = store[0]?.params?.largeMultiSendJob;
        expect(job).toBeTruthy();
        expect(job.approvedPlan.proof.preparePid).toBe(preparePid);
        expect(job.batches.every((batch) => ['broadcast', 'confirmed'].includes(batch.state))).toBe(true);
    }, 120_000);
});
