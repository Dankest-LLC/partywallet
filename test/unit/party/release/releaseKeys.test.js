// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { createHash } from 'node:crypto';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

import { describe, expect, it } from 'vitest';

const root = process.cwd();
const verifyScript = join(root, 'tools', 'release', 'verify.sh');
const scratchRoot = join(root, 'tmp');
const releaseFixture = process.env.PARTYWALLET_RELEASE_FIXTURE_DIR
    || join(scratchRoot, 'v0.2.1-party');
const releasePin = JSON.parse(readFileSync(
    join(root, 'tools', 'release', 'pins', 'release-key-pin.json'),
    'utf8',
));
const partyReleaseFingerprint = 'E408475F63159FF61EA06A74FA47076E2723B47B';

function run(command, args, options = {}) {
    return spawnSync(command, args, {
        cwd: root,
        encoding: 'utf8',
        timeout: 30_000,
        ...options,
    });
}

function verify(input, tag) {
    const env = { ...process.env };
    delete env.XCHAIN_VERIFY_KEY;
    delete env.XCHAIN_RELEASE_TAG;
    return run('bash', [verifyScript, '--input', input, '--tag', tag], { env });
}

describe('PartyWallet release keys', () => {
    const realFixtureTest = existsSync(join(releaseFixture, 'RELEASE_HASHES.txt.asc'))
        ? it
        : it.skip;

    realFixtureTest('expects the release-key pin when --key is omitted', () => {
        const result = verify(releaseFixture, 'v0.2.1');

        expect(result.stderr).toContain(
            `signature must come from ${releasePin.fingerprint} `
            + '(via tools/release/pins/release-key-pin.json)',
        );
        if (releasePin.fingerprint === partyReleaseFingerprint) {
            expect(result.status, result.stderr).toBe(0);
            expect(result.stderr).toContain(
                `signer ok - ${releasePin.signingSubkey} (primary ${releasePin.fingerprint})`,
            );
        } else {
            expect(result.status).toBe(1);
            expect(result.stderr).not.toContain('verify.sh: ok');
        }
    });

    it('refuses a manifest signed by another key', () => {
        mkdirSync(scratchRoot, { recursive: true });
        const fixture = mkdtempSync(join(scratchRoot, 'release-wrong-key-'));
        const gpgHome = join(fixture, 'gnupg');
        mkdirSync(gpgHome, { mode: 0o700 });

        const artifact = join(fixture, 'artifact.bin');
        const manifest = join(fixture, 'RELEASE_HASHES.txt');
        const bytes = 'signed by a non-PartyWallet test key\n';
        const digest = createHash('sha256').update(bytes).digest('hex');
        writeFileSync(artifact, bytes);
        writeFileSync(manifest, [
            '# PartyWallet release manifest',
            '# manifest-version: 2',
            '# tag: v9.9.9',
            '# tag-commit: 0000000000000000000000000000000000000000',
            '# built: 2026-12-02T00:00:00Z',
            '# dev-mock-gate: enforced',
            '# artifacts: 1',
            '# profile default: ./artifact.bin',
            `${digest}  ./artifact.bin`,
            '',
        ].join('\n'));

        const generated = run('gpg', [
            '--homedir', gpgHome,
            '--batch',
            '--passphrase', '',
            '--quick-generate-key',
            'Other Release Test',
            'ed25519',
            'sign',
            '1d',
        ]);
        expect(generated.status, generated.stderr).toBe(0);

        const signed = run('gpg', [
            '--homedir', gpgHome,
            '--batch',
            '--yes',
            '--armor',
            '--detach-sign',
            '--output', `${manifest}.asc`,
            manifest,
        ]);
        expect(signed.status, signed.stderr).toBe(0);

        const validOtherSignature = run('gpg', [
            '--homedir', gpgHome,
            '--batch',
            '--verify',
            `${manifest}.asc`,
            manifest,
        ]);
        expect(validOtherSignature.status, validOtherSignature.stderr).toBe(0);

        const result = verify(fixture, 'v9.9.9');
        expect(result.status).toBe(1);
        expect(result.stderr).toContain(
            `signature must come from ${releasePin.fingerprint} `
            + '(via tools/release/pins/release-key-pin.json)',
        );
        expect(result.stderr).toContain('gpg could not verify the signature');
        expect(result.stderr).not.toContain('verify.sh: ok');
    });
});
