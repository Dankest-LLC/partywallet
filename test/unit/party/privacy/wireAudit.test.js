// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import { WIRE_AUDIT } from '../../../../packages/core/src/privacy/wireAudit.js';

describe('PartyWallet wire audit', () => {
    it('discloses Kraken coin-pair requests without address data', () => {
        const entry = WIRE_AUDIT.find(({ host }) => host === 'api.kraken.com');

        expect(entry).toMatchObject({
            party: 'third',
            why: 'fallback USD price and chart for BTC and DOGE',
            control: 'Settings › Privacy › coin statistics (ON by default; never requested on test networks)',
            shells: ['web', 'desktop', 'extension', 'mobile'],
            source: 'packages/party/src/prices/index.js',
        });
        expect(entry.carries).toContain('requested coin pair');
        expect(entry.carries).toContain('no addresses');
    });
});
