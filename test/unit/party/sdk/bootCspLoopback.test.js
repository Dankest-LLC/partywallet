// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import { buildMetaContentSecurityPolicyFor, connectSourcesWith } from '../../../../packages/web/src/csp.js';

function connectSrc(policy) {
    const directive = policy.split(';').map((part) => part.trim()).find((part) => part.startsWith('connect-src '));
    return directive.split(/\s+/).slice(1);
}

describe('PartyWallet CSP', () => {
    it('admits the loopback regtest servers in the built document meta', () => {
        expect(connectSrc(buildMetaContentSecurityPolicyFor())).toContain('http://127.0.0.1:*');
    });

    it('admits them in the boot-time meta even with no saved servers', () => {
        expect(connectSourcesWith([])).toContain('http://127.0.0.1:*');
    });
});
