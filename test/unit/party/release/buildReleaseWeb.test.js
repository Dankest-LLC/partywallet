// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { execFileSync, spawnSync } from 'node:child_process';
import {
    chmodSync,
    mkdirSync,
    mkdtempSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const root = process.cwd();
const script = join(root, 'tools', 'party', 'build-release-web.sh');
const scratchRoot = join(root, 'tmp');
const tag = 'v0.2.2';
const taggedToolchain = JSON.parse(execFileSync(
    'git',
    ['-C', root, 'show', `${tag}:tools/release/toolchain.json`],
    { encoding: 'utf8' },
));
const pinnedNodeVersion = taggedToolchain.node.version;

function run(args, env = process.env) {
    return spawnSync('bash', [script, ...args], {
        cwd: root,
        encoding: 'utf8',
        env,
        timeout: 30_000,
    });
}

describe('PartyWallet web release builder', () => {
    it('reads the tagged Node pin when the default toolchain is missing', () => {
        mkdirSync(scratchRoot, { recursive: true });
        const fakeHome = mkdtempSync(join(scratchRoot, 'release-web-home-'));
        const out = join(fakeHome, 'out');
        const env = { ...process.env, HOME: fakeHome };
        delete env.PARTYWALLET_NODE_DIR;

        const result = run(['--tag', tag, '--out', out, '--allow-unsigned'], env);
        const platform = process.platform === 'darwin' ? 'darwin' : 'linux';
        const architecture = process.arch === 'arm64' ? 'arm64' : 'x64';
        const expectedNode = join(
            fakeHome,
            '.partywallet-release',
            'toolchain',
            `node-v${pinnedNodeVersion}-${platform}-${architecture}`,
            'bin',
            'node',
        );

        expect(result.status).toBe(2);
        expect(result.stderr.trim()).toBe(
            `build-release-web.sh: expected Node v${pinnedNodeVersion} at ${expectedNode}`,
        );
        expect(result.stdout).toBe('');
    });

    it('refuses a node executable that reports the wrong version', () => {
        mkdirSync(scratchRoot, { recursive: true });
        const fixture = mkdtempSync(join(scratchRoot, 'release-web-node-'));
        const nodeDir = join(fixture, 'bin');
        const node = join(nodeDir, 'node');
        mkdirSync(nodeDir);
        writeFileSync(node, '#!/usr/bin/env bash\nprintf "v0.0.0\\n"\n');
        chmodSync(node, 0o755);

        const result = run([
            '--tag', tag,
            '--out', join(fixture, 'out'),
            '--node-dir', nodeDir,
            '--allow-unsigned',
        ]);

        expect(result.status).toBe(2);
        expect(result.stderr.trim()).toBe(
            `build-release-web.sh: expected Node v${pinnedNodeVersion} at ${node}, found v0.0.0`,
        );
        expect(result.stdout).toBe('');
    });
});
