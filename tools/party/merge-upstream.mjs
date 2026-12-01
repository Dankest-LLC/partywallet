#!/usr/bin/env node
// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Merge upstream/develop into the current branch and keep PartyWallet's own version lines.
// (Every upstream release bumps the same version lines the fork owns, so each merge conflicts there.)
//
// Usage: node tools/party/merge-upstream.mjs [--ref upstream/develop] [--no-fetch]
// It never commits; after it runs, review `git diff --cached` and commit the merge yourself.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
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

/** Resolve conflict hunks made only of version lines to our side; report whether any hunk is left. */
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
        let j = i + 1;
        while (j < lines.length && !lines[j].startsWith('=======')) ours.push(lines[j++]);
        j += 1;
        while (j < lines.length && !lines[j].startsWith('>>>>>>> ')) theirs.push(lines[j++]);
        const versionOnly = [...ours, ...theirs].every((line) => line.trim() === '' || VERSION_LINE.test(line));
        if (versionOnly) {
            out.push(...ours);
        } else {
            unresolved += 1;
            out.push(lines[i], ...ours, '=======', ...theirs, lines[j]);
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
    const mergeCode = gitStatus('merge', '--no-ff', '--no-commit', ref);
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
