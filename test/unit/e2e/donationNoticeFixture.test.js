// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const fixturePath = resolve(process.cwd(), 'test/e2e/fixtures/wallet.js');
const fixture = readFileSync(fixturePath, 'utf8');

function exportedFunctionBody(name) {
    const start = fixture.indexOf(`export async function ${name}`);
    const nextExport = fixture.indexOf('\nexport ', start + 1);
    expect(start).toBeGreaterThanOrEqual(0);
    return fixture.slice(start, nextExport < 0 ? fixture.length : nextExport);
}

describe('PartyWallet e2e donation notice helpers', () => {
    it('returns immediately without querying for an unsupported onboarding notice', () => {
        const helper = exportedFunctionBody('acknowledgeDonationNotice');

        expect(helper).toContain('return false;');
        expect(helper).not.toContain("name: 'Automatic Donations'");
        expect(helper).not.toContain('KDF_STEP_MS');
        expect(helper).not.toContain('turnOffDonations');
    });

    it('keeps import acknowledgement on the same immediate path', () => {
        const helper = exportedFunctionBody('acknowledgeImportNotice');

        expect(helper).toContain('return acknowledgeDonationNotice(page, ads);');
    });
});
