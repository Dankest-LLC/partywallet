// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sweep } from '../../../tools/release/feed-sweep.mjs';

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const sha512 = (text) => createHash('sha512').update(text).digest('base64');

function manifest(tag, name, digest) {
    return [
        '# XChain Wallet release manifest',
        '# manifest-version: 1',
        `# tag: ${tag}`,
        `# tag-commit: ${'0'.repeat(40)}`,
        '# built: 2026-11-28T00:00:00Z',
        '# dev-mock-gate: enforced',
        '# artifacts: 1',
        `${digest}  ./${name}`,
        '',
    ].join('\n');
}

function pointer(version, name, bytes) {
    return [
        `version: ${version}`,
        'files:',
        `  - url: ${name}`,
        `    sha512: ${sha512(bytes)}`,
        `    size: ${Buffer.byteLength(bytes)}`,
        `path: ${name}`,
        `sha512: ${sha512(bytes)}`,
        "releaseDate: '2026-11-28T00:00:00.000Z'",
        '',
    ].join('\n');
}

function fixture(pointerVersion) {
    const root = mkdtempSync(join(tmpdir(), 'feed-own-manifest-'));
    const name = 'xchain-wallet-x86_64.AppImage';
    const bytes = 'bytes-two';
    mkdirSync(join(root, 'desktop'), { recursive: true });
    mkdirSync(join(root, 'RELEASE_HASHES'), { recursive: true });
    writeFileSync(join(root, 'desktop', name), bytes);
    for (const [tag, digest] of [['v0.333.1', sha256('bytes-one')], ['v0.333.2', sha256(bytes)]]) {
        writeFileSync(join(root, 'RELEASE_HASHES', `${tag}.txt`), manifest(tag, name, digest));
        writeFileSync(join(root, 'RELEASE_HASHES', `${tag}.txt.asc`), 'signature\n');
    }
    writeFileSync(join(root, 'desktop', 'stable-linux.yml'), pointer(pointerVersion, name, bytes));
    return root;
}

describe('desktop pointer own-manifest hashes', () => {
    it('rejects another release digest and accepts its matching release', () => {
        const mismatch = sweep(fixture('0.333.1'));
        expect(mismatch.findings.map(({ code }) => code)).toEqual(['POINTER-HASH']);
        expect(mismatch.findings[0].detail).toMatch(/v0\.333\.1 manifest does not record/);
        expect(sweep(fixture('0.333.2')).findings).toEqual([]);
    });
});
