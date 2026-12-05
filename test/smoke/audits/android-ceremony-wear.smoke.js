// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const read = (path) => readFileSync(new URL(path, new URL('../../../', import.meta.url)), 'utf8');
const ceremony = read('tools/release/android-ceremony.sh');
const expected = read('tools/release/expected-artifacts.txt');
const lanes = read('tools/release/shipped-lanes.txt');

assert.match(ceremony, /\.\/gradlew --no-daemon clean bundleRelease/);
assert.match(
    ceremony,
    /RAW_WEAR_AAB="\$ANDROID_DIR\/wear\/build\/outputs\/bundle\/release\/wear-release\.aab"/,
);
assert.match(ceremony, /WEAR_AAB_NAME="partywallet-wear-v\$\{ARTIFACT_VERSION\}\.aab"/);
assert.match(
    ceremony,
    /WEAR_VERSION_CODE="\$\(node "\$MOBILE_DIR\/scripts\/version\.js" "\$TAG" --wear\)"/,
);
assert.match(ceremony, /could not derive a Wear versionCode from \$TAG/);
assert.match(
    ceremony,
    /verify-wear-manifest\.mjs" \\\n+\s+"\$WORK_DIR\/wear-merged-manifest\.xml" \\\n+\s+--version-code "\$WEAR_VERSION_CODE"/,
);

const wearVerify = ceremony.indexOf('verify-wear-manifest.mjs');
const phoneSign = ceremony.indexOf('sign_with_k9 "$WORK_DIR/$AAB_NAME"');
const wearSign = ceremony.indexOf('sign_with_k9 "$WORK_DIR/$WEAR_AAB_NAME"');
assert.ok(wearVerify > 0 && wearVerify < phoneSign);
assert.ok(phoneSign > 0 && phoneSign < wearSign);
assert.match(
    ceremony,
    /mv "\$WORK_DIR\/\$WEAR_AAB_NAME" "\$OUTPUT_DIR\/\$WEAR_AAB_NAME"/,
);
const stagedList = ceremony.slice(
    ceremony.indexOf('==> staged in'),
    ceremony.indexOf('==> K10 certificate fingerprint'),
);
assert.match(
    stagedList,
    /\$AAB_NAME   \(Play upload; NEVER hosted publicly\)"\necho "    \$WEAR_AAB_NAME   \(Play upload, Wear OS; NEVER hosted publicly\)/,
);
assert.match(ceremony, /sign all three artifacts/);
assert.match(ceremony, /sign all four artifacts/);
assert.doesNotMatch(ceremony, /both artifacts/);

const signWithK9 = ceremony.match(/(sign_with_k9\(\) \{[\s\S]*?\n\})\nsign_with_k9/)?.[1];
assert.ok(signWithK9);
const scratchRoot = join(root, 'tmp');
mkdirSync(scratchRoot, { recursive: true });
const unsignedFixture = mkdtempSync(join(scratchRoot, 'android-ceremony-unsigned-'));
try {
    const artifact = join(unsignedFixture, 'unsigned.aab');
    const jarsigner = join(unsignedFixture, 'jarsigner');
    writeFileSync(artifact, 'unsigned');
    writeFileSync(
        jarsigner,
        '#!/usr/bin/env bash\nif [ "${1:-}" = "-verify" ]; then\n    echo "jar is unsigned."\nfi\nexit 0\n',
    );
    chmodSync(jarsigner, 0o755);
    const unsignedResult = spawnSync('bash', ['-c', `${signWithK9}\ndie() { echo "$*" >&2; exit 1; }\nsign_with_k9 "$1"`, 'bash', artifact], {
        encoding: 'utf8',
        env: {
            ...process.env,
            PATH: `${unsignedFixture}:${process.env.PATH ?? ''}`,
            XCHAIN_K9_ALIAS: 'upload',
            XCHAIN_K9_KEYSTORE: join(unsignedFixture, 'upload.p12'),
        },
    });
    assert.notEqual(unsignedResult.status, 0);
    assert.match(unsignedResult.stderr, /K9 signature did not verify/);
} finally {
    rmSync(unsignedFixture, { recursive: true, force: true });
}

const directApkLeg = ceremony.slice(
    ceremony.indexOf('# 3. Derive the universal APK'),
    ceremony.indexOf('# 3a. Record'),
);
assert.doesNotMatch(directApkLeg, /WEAR_AAB_NAME/);
assert.match(
    expected,
    /^optional\s+partywallet-wear-v\*\.aab\s+store\s+-\s+deferred-android$/m,
);
assert.match(expected, /^#\s+wear[\s\S]{0,250}NEVER hosted publicly/im);
assert.match(
    lanes,
    /^android\s+NOT-SHIPPED\s+store-only\s+partywallet-android-v\*\.aab\s+partywallet-wear-v\*\.aab\s+partywallet-android-v\*\[0-9\]\.apk$/m,
);
assert.match(
    lanes,
    /^android-full\s+NOT-SHIPPED\s+store-only\s+partywallet-android-v\*-full\.apk$/m,
);

console.log(`android-ceremony-wear: 21 checks passed (${root})`);
