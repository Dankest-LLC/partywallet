// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    chmodSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT_SOURCE = resolve('packages/mobile/scripts/wear-acceptance.sh');
const NOTIFY_SOURCE = resolve('packages/mobile/scripts/dumpsys-notify.js');
const UI_DUMP_SOURCE = resolve('packages/mobile/scripts/ui-dump.js');
const fixtureRoot = resolve('tmp');
const fixtures = [];

afterEach(() => fixtures.splice(0).forEach((path) => rmSync(path, { recursive: true, force: true })));

describe('wear-acceptance.sh watch launch', () => {
    it.each(['balances', 'alerts', 'privacy'])(
        'launches the watch after driving %s and before reading its UI',
        (caseName) => {
            const fixture = makeFixture();
            run(fixture, caseName);
            const commands = readFileSync(fixture.log, 'utf8').trim().split('\n');
            const driver = commands.findIndex((line) => line.includes(`WatchAcceptanceDriverTest#${caseName}`));
            const forceStop = commands.indexOf(
                'adb -s WATCH shell am force-stop io.xchain.wallet.android.debug',
            );
            const start = commands.indexOf(
                'adb -s WATCH shell am start -W -n io.xchain.wallet.android.debug/io.xchain.wallet.android.wear.MainActivity',
            );
            const firstDump = commands.indexOf(
                'adb -s WATCH shell uiautomator dump /sdcard/xchain-wear.xml',
            );

            expect(driver).toBeGreaterThanOrEqual(0);
            expect(forceStop).toBeGreaterThan(driver);
            expect(start).toBeGreaterThan(forceStop);
            expect(firstDump).toBeGreaterThan(start);
        },
    );
});

function makeFixture() {
    mkdirSync(fixtureRoot, { recursive: true });
    const root = mkdtempSync(join(fixtureRoot, 'wear-acceptance-launch-'));
    fixtures.push(root);
    const bin = join(root, 'bin');
    const log = join(root, 'commands.log');
    put(join(root, 'packages/mobile/scripts/wear-acceptance.sh'), readFileSync(SCRIPT_SOURCE), 0o755);
    put(join(root, 'packages/mobile/scripts/dumpsys-notify.js'), readFileSync(NOTIFY_SOURCE));
    put(join(root, 'packages/mobile/scripts/ui-dump.js'), readFileSync(UI_DUMP_SOURCE));
    put(join(root, 'package.json'), '{"type":"module"}\n');
    put(join(root, 'test/fixtures/watch/expected/balances.json'), JSON.stringify({
        'snapshot-rows50': {
            fiat: {
                header: { text: 'Balances' },
                lines: [],
            },
        },
    }));
    put(log, '');
    put(
        join(root, 'packages/mobile/scripts/watch-test.sh'),
        '#!/usr/bin/env bash\nprintf "watch-test.sh %s\\n" "$*" >> "$FAKE_COMMAND_LOG"\n',
        0o755,
    );
    put(join(bin, 'adb'), fakeAdb, 0o755);
    return { root, bin, log };
}

function run(fixture, caseName) {
    return spawnSync('/bin/bash', ['packages/mobile/scripts/wear-acceptance.sh', caseName], {
        cwd: fixture.root,
        encoding: 'utf8',
        env: {
            ...process.env,
            FAKE_COMMAND_LOG: fixture.log,
            PATH: `${fixture.bin}:${process.env.PATH}`,
            WEAR_ACCEPTANCE_TIMEOUT_SECONDS: '0',
            WEAR_PHONE_SERIAL: 'PHONE',
            WEAR_WATCH_SERIAL: 'WATCH',
        },
    });
}

function put(path, contents, mode) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents);
    if (mode) chmodSync(path, mode);
}

const fakeAdb = `#!/usr/bin/env bash
printf 'adb %s\\n' "$*" >> "$FAKE_COMMAND_LOG"
if [ "$3 $4 $5" = 'shell dumpsys notification' ]; then
    printf '%s\\n' 'NotificationRecord(1: pkg=io.xchain.wallet.android.debug user=u: Notification(channel=alert))'
    printf '%s\\n' '  extras={' '    android.title=String (Watch acceptance alert)' '  }'
    printf '%s\\n' 'NotificationRecord(2: pkg=io.xchain.wallet.android.debug user=u: Notification(channel=payment))'
    printf '%s\\n' '  extras={' '    android.title=String (Payment due)' '  }' '  actions={' '    [0] "Open on phone" -> PendingIntent{1}' '  }'
fi
`;
