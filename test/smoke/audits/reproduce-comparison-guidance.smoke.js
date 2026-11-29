// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const expected = read('tools/release/expected-artifacts.txt');

const lanes = [
    {
        name: 'extension',
        artifact: 'xchain-wallet-extension-v*.zip',
        extract: /unpack|extract/i,
    },
    {
        name: 'web',
        artifact: 'xchain-wallet-web-v*.tar.gz',
        extract: /unpack|extract/i,
    },
];

for (const lane of lanes) {
    const reproduce = read(`packages/${lane.name}/scripts/reproduce.sh`);
    const build = read(`packages/${lane.name}/scripts/build.sh`);
    assert.match(expected, new RegExp(lane.artifact.replaceAll('.', '\\.').replace('*', '.*')),
        `${lane.name} has a packaged artifact row in the official manifest`);
    assert.doesNotMatch(reproduce, /diffing against the published\s+RELEASE_HASHES\.txt/i,
        `${lane.name} does not promise a direct per-file to package-manifest diff`);
    assert.doesNotMatch(reproduce, /Compare the above against the official RELEASE_HASHES\.txt/i,
        `${lane.name} does not print the impossible direct comparison`);
    assert.match(reproduce, /signed release manifest covers the packaged/i,
        `${lane.name} names the package versus per-file distinction`);
    assert.match(reproduce, lane.extract,
        `${lane.name} directs the verifier to unpack the packaged artifact`);
    assert.match(build, /find \. -type f[\s\S]*sha256sum/,
        `${lane.name} build output remains a per-file content manifest`);
}

console.log('OK: reproduce comparison guidance distinguishes packaged and per-file manifests');
