// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PARTY_FORK_SMOKES } from '../../smoke/party-fork-smokes.js';

const smokeRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'smoke');

describe('PartyWallet smoke difference catalog', () => {
    it('keeps every fork smoke named, reasoned, unique, and present', () => {
        const files = PARTY_FORK_SMOKES.map(({ file }) => file);

        expect(PARTY_FORK_SMOKES).toHaveLength(52);
        expect(new Set(files).size).toBe(files.length);
        for (const { file, reason } of PARTY_FORK_SMOKES) {
            expect(file).toMatch(/^[^/]+(?:\/[^/]+)*\.smoke\.js$/);
            expect(reason.trim().length).toBeGreaterThan(20);
            expect(existsSync(join(smokeRoot, file)), file).toBe(true);
        }
    });
});
