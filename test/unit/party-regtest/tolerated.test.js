// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';

import { TOLERATED } from '../../e2e/party-regtest/tolerated.js';
import { SERVER_ROWS } from '../../e2e/party-regtest/venue.js';

const matchPw072 = (status, url) => TOLERATED.find(({ id }) => id === 'PW-072').match({
    text: `Failed to load resource: the server responded with a status of ${status} (Bad Gateway)`,
    url,
}, {});

describe('party regtest tolerated console errors', () => {
    it('tolerates a Dogeparty 502', () => {
        expect(matchPw072(502, SERVER_ROWS.dogeparty)).toBe(true);
    });

    it('does not tolerate a Dogeparty 500', () => {
        expect(matchPw072(500, SERVER_ROWS.dogeparty)).toBe(false);
    });

    it('does not tolerate a Counterparty 502', () => {
        expect(matchPw072(502, SERVER_ROWS.counterparty)).toBe(false);
    });
});
