// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

/** @vitest-environment node */

import { readFileSync } from 'node:fs';

import * as openpgp from 'openpgp';
import { describe, expect, it } from 'vitest';

import {
    UPDATE_PINNED_FINGERPRINT,
    UPDATE_PINNED_PUBKEY_ARMORED,
} from '../../../../packages/desktop/main/updateVerify.js';

const security = readFileSync(new URL('../../../../SECURITY.md', import.meta.url), 'utf8');

describe('PartyWallet desktop release key', () => {
    it('pins the primary key fingerprint published in SECURITY.md', async () => {
        const published = /Release signing PGP fingerprint:\s*([0-9A-F]{40})/.exec(security)?.[1];

        expect(published).toBeDefined();
        expect(UPDATE_PINNED_FINGERPRINT).toBe(published);

        const key = await openpgp.readKey({ armoredKey: UPDATE_PINNED_PUBKEY_ARMORED });
        expect(key.getFingerprint().toUpperCase()).toBe(published);
    });
});
