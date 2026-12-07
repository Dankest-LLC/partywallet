// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Production build of packages/web for the regtest form suite, keyed to the source under test.
//
// The key is HEAD plus a hash of any uncommitted change under packages/, so a build made
// before an edit is never served after it. A finished build carries a stamp file.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scratchRoot } from './venue.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const STAMP = '.pw-regtest-built';

function git(args) {
    return execFileSync('git', ['-C', REPO, ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}

/** The build key: HEAD, plus a hash of uncommitted changes under packages/ when there are any. */
export function sourceKey() {
    const head = git(['rev-parse', 'HEAD']).trim();
    const diff = git(['diff', 'HEAD', '--', 'packages']);
    const untracked = git(['ls-files', '--others', '--exclude-standard', '--', 'packages']).split('\n').filter(Boolean);
    if (!diff && !untracked.length) return head.slice(0, 12);
    const hash = crypto.createHash('sha256').update(diff);
    for (const file of untracked) {
        hash.update(file);
        try { hash.update(fs.readFileSync(path.join(REPO, file))); } catch { /* vanished mid-read */ }
    }
    return `${head.slice(0, 12)}-dirty-${hash.digest('hex').slice(0, 10)}`;
}

/**
 * Return a dist folder built from the current source, building it when absent.
 * PW_REGTEST_DIST serves a given folder instead (its freshness is then the caller's).
 */
export function ensureBuild(log = console.log) {
    if (process.env.PW_REGTEST_DIST) {
        const given = path.resolve(process.env.PW_REGTEST_DIST);
        if (!fs.existsSync(path.join(given, 'index.html'))) throw new Error(`PW_REGTEST_DIST ${given} has no index.html`);
        log(`[party-regtest] serving the given build ${given}; its freshness is not checked`);
        return given;
    }
    const key = sourceKey();
    const root = process.env.PW_REGTEST_DIST_ROOT || path.join(scratchRoot(), 'dist');
    let dir = path.join(root, key);
    if (fs.existsSync(path.join(dir, STAMP))) {
        log(`[party-regtest] reusing build ${key}`);
        return dir;
    }
    // A half-written folder from an interrupted build is left alone; build beside it.
    if (fs.existsSync(dir)) dir = `${dir}-${Date.now()}`;
    fs.mkdirSync(root, { recursive: true });
    const logFile = `${dir}.build.log`;
    log(`[party-regtest] building packages/web at ${key} into ${dir}`);
    const out = fs.openSync(logFile, 'a');
    const res = spawnSync('pnpm', [
        '--config.verify-deps-before-run=false', '--dir', path.join(REPO, 'packages/web'),
        'run', 'build', '--outDir', dir, '--emptyOutDir',
    ], { stdio: ['ignore', out, out], timeout: 900_000 });
    fs.closeSync(out);
    if (res.status !== 0 || !fs.existsSync(path.join(dir, 'index.html'))) {
        const tail = fs.readFileSync(logFile, 'utf8').split('\n').slice(-15).join('\n');
        throw new Error(`production build failed (exit ${res.status}${res.error ? `, ${res.error.message}` : ''}); log ${logFile}:\n${tail}`);
    }
    fs.writeFileSync(path.join(dir, STAMP), `${key}\n${new Date().toISOString()}\n`);
    return dir;
}
