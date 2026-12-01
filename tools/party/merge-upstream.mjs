#!/usr/bin/env node
// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Merge upstream/develop into the current branch and keep PartyWallet's own version lines.
// (Every upstream release bumps the same version lines the fork owns, so each merge conflicts there.)
//
// Usage: node tools/party/merge-upstream.mjs [--ref upstream/develop] [--no-fetch] [--root <checkout>]
// It never commits; after it runs, review `git diff --cached` and commit the merge yourself.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const USAGE = 'Usage: node tools/party/merge-upstream.mjs [--ref upstream/develop] [--no-fetch] [--root <checkout>]\nMerges the ref into the checkout without committing and keeps PartyWallet version lines.';
// Refuse unknown flags so a typo or --help never starts a merge.
const KNOWN_FLAGS = new Set(['--ref', '--no-fetch', '--root']);
const VALUE_FLAGS = new Set(['--ref', '--root']);
function checkArgs(list) {
    for (let i = 0; i < list.length; i += 1) {
        if (list[i] === '--help' || list[i] === '-h') return 'help';
        if (!KNOWN_FLAGS.has(list[i])) return `unknown argument: ${list[i]}`;
        if (VALUE_FLAGS.has(list[i])) {
            if (!list[i + 1] || list[i + 1].startsWith('--')) return `${list[i]} needs a value`;
            i += 1;
        }
    }
    return null;
}
const argProblem = checkArgs(args);
if (argProblem === 'help') { console.log(USAGE); process.exit(0); }
if (argProblem) { console.error(`merge-upstream: ${argProblem}\n${USAGE}`); process.exit(2); }
const ROOT = args.includes('--root')
    ? resolve(args[args.indexOf('--root') + 1])
    : resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ref = args.includes('--ref') ? args[args.indexOf('--ref') + 1] : 'upstream/develop';
const fetch = !args.includes('--no-fetch');

const VERSION_LINE = /^\s*("version(_name)?"\s*:\s*"[^"]*",?|(\/\/ PartyWallet fork seam: .*release number.*)|export const WALLET_VERSION = '[^']*';)\s*$/;

function git(...gitArgs) {
    return execFileSync('git', ['-C', ROOT, ...gitArgs], { encoding: 'utf8' });
}

function gitStatus(...gitArgs) {
    try {
        execFileSync('git', ['-C', ROOT, ...gitArgs], { stdio: 'pipe' });
        return 0;
    } catch (error) {
        return error.status ?? 1;
    }
}

/**
 * Take our side of a conflict hunk when upstream changed nothing in it but version lines.
 * (Hunks carry a base section from merge.conflictStyle=diff3; a hunk without one counts only if it is all version lines.)
 */
export function keepOurVersionLines(text) {
    const lines = text.split('\n');
    const out = [];
    let unresolved = 0;
    for (let i = 0; i < lines.length; i += 1) {
        if (!lines[i].startsWith('<<<<<<< ')) {
            out.push(lines[i]);
            continue;
        }
        const ours = [];
        const theirs = [];
        let base = null;
        let baseMarker = '';
        let j = i + 1;
        while (j < lines.length && !lines[j].startsWith('|||||||') && !lines[j].startsWith('=======')) ours.push(lines[j++]);
        if (lines[j]?.startsWith('|||||||')) {
            baseMarker = lines[j];
            base = [];
            j += 1;
            while (j < lines.length && !lines[j].startsWith('=======')) base.push(lines[j++]);
        }
        j += 1;
        while (j < lines.length && !lines[j].startsWith('>>>>>>> ')) theirs.push(lines[j++]);
        const isVersion = (line) => line.trim() === '' || VERSION_LINE.test(line);
        const upstreamOnlyBumped = base !== null && base.length === theirs.length
            && theirs.every((line, k) => line === base[k] || (isVersion(line) && isVersion(base[k])));
        const versionOnly = [...ours, ...theirs].every(isVersion);
        if (upstreamOnlyBumped || versionOnly) {
            out.push(...ours);
        } else {
            unresolved += 1;
            out.push(lines[i], ...ours, ...(base ? [baseMarker, ...base] : []), '=======', ...theirs, lines[j]);
        }
        i = j;
    }
    return { text: out.join('\n'), unresolved };
}

function main() {
    if (git('status', '--porcelain', '--untracked-files=no').trim()) {
        console.error('Refusing to merge: commit or set aside the tracked changes first.');
        process.exit(2);
    }
    if (fetch) git('fetch', 'upstream');
    const mergeCode = gitStatus('-c', 'merge.conflictStyle=diff3', 'merge', '--no-ff', '--no-commit', ref);
    const conflicted = git('diff', '--name-only', '--diff-filter=U').split('\n').filter(Boolean);
    const kept = [];
    const left = [];
    for (const file of conflicted) {
        const path = join(ROOT, file);
        const { text, unresolved } = keepOurVersionLines(readFileSync(path, 'utf8'));
        if (unresolved === 0) {
            writeFileSync(path, text);
            git('add', '--', file);
            kept.push(file);
        } else {
            left.push(file);
        }
    }
    console.log(`Merged ${ref} without committing (git merge exit ${mergeCode}).`);
    console.log(`Kept PartyWallet version lines in ${kept.length} file(s)${kept.length ? `: ${kept.join(', ')}` : ''}.`);
    if (left.length) {
        console.log(`Resolve these by hand at their seams: ${left.join(', ')}`);
        console.log('Next: fix them, `git add` each, then `git grep -n "PartyWallet fork seam"` and run the fork tests.');
        process.exit(1);
    }
    console.log('Next: review `git diff --cached`, run `pnpm run test:party`, then commit the merge.');
}

if (import.meta.url === `file://${process.argv[1]}`) main();
