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

const SOURCE = resolve('packages/mobile/scripts/wear-acceptance.sh');
const NOTIFY_SOURCE = resolve('packages/mobile/scripts/dumpsys-notify.js');
const UI_DUMP_SOURCE = resolve('packages/mobile/scripts/ui-dump.js');
const fixtureRoot = resolve('tmp');
const fixtures = [];

afterEach(() => fixtures.splice(0).forEach((path) => rmSync(path, { recursive: true, force: true })));

describe('wear-acceptance.sh alerts', () => {
    it('reads unredacted notifications and taps the Alerts node center', () => {
        const fixture = makeFixture();
        const result = run(fixture);
        const commands = readFileSync(fixture.log, 'utf8');

        expect(result.status, result.stderr).toBe(0);
        expect(commands).toContain('dumpsys notification --noredact');
        expect(commands).toContain('input tap 225 65');
        expect(commands).not.toContain('input tap 370 80');
    });

    it('exits 1 when the Alerts node is absent', () => {
        const fixture = makeFixture();
        const result = run(fixture, { FAKE_MISSING_ALERTS: '1' });

        expect(result.status).toBe(1);
        expect(result.stderr).toContain('wear-acceptance: missing W3 Alerts button');
    });
});

function makeFixture() {
    mkdirSync(fixtureRoot, { recursive: true });
    const root = mkdtempSync(join(fixtureRoot, 'wear-acceptance-alerts-'));
    fixtures.push(root);
    const bin = join(root, 'bin');
    const log = join(root, 'commands.log');
    put(join(root, 'packages/mobile/scripts/wear-acceptance.sh'), readFileSync(SOURCE), 0o755);
    put(join(root, 'packages/mobile/scripts/dumpsys-notify.js'), readFileSync(NOTIFY_SOURCE));
    put(join(root, 'packages/mobile/scripts/ui-dump.js'), readFileSync(UI_DUMP_SOURCE));
    put(join(root, 'package.json'), '{"type":"module"}\n');
    put(log, '');
    put(
        join(root, 'packages/mobile/scripts/watch-test.sh'),
        '#!/usr/bin/env bash\nprintf "watch-test.sh %s\\n" "$*" >> "$FAKE_COMMAND_LOG"\n',
        0o755,
    );
    put(join(bin, 'adb'), fakeAdb, 0o755);
    return { root, bin, log };
}

function run(fixture, overrides = {}) {
    return spawnSync('/bin/bash', ['packages/mobile/scripts/wear-acceptance.sh', 'alerts'], {
        cwd: fixture.root,
        encoding: 'utf8',
        env: {
            ...process.env,
            FAKE_COMMAND_LOG: fixture.log,
            FAKE_MISSING_ALERTS: '',
            PATH: `${fixture.bin}:${process.env.PATH}`,
            WEAR_PHONE_SERIAL: 'PHONE',
            WEAR_WATCH_SERIAL: 'WATCH',
            ...overrides,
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
if [ "$3 $4" = 'shell cat' ]; then
    alerts=''
    [ -n "$FAKE_MISSING_ALERTS" ] || alerts='<node text="Alerts" bounds="[150,40][300,90]"/>'
    printf '<hierarchy>%s<node text="Watch acceptance alert" bounds="[0,100][400,140]"/><node text="complication text 1 alert" bounds="[0,140][400,180]"/><node text="Tile text 1 alert" bounds="[0,180][400,220]"/></hierarchy>\\n' "$alerts"
elif [ "$3 $4 $5" = 'shell dumpsys notification' ]; then
    printf '%s\\n' 'NotificationRecord(1: pkg=io.xchain.wallet.android.debug user=u: Notification(channel=alert))'
    printf '%s\\n' '  extras={'
    if [[ " $* " == *' --noredact '* ]]; then
        printf '%s\\n' '    android.title=String (Watch acceptance alert)'
    else
        printf '%s\\n' '    android.title=String [length=22]'
    fi
    printf '%s\\n' '  }'
    printf '%s\\n' 'NotificationRecord(2: pkg=io.xchain.wallet.android.debug user=u: Notification(channel=payment))'
    printf '%s\\n' '  extras={'
    if [[ " $* " == *' --noredact '* ]]; then
        printf '%s\\n' '    android.title=String (Payment due)'
    else
        printf '%s\\n' '    android.title=String [length=11]'
    fi
    printf '%s\\n' '  }' '  actions={' '    [0] "Open on phone" -> PendingIntent{1}' '  }'
fi
`;
