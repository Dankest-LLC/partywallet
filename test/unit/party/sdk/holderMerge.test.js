// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it, vi } from 'vitest';
import { createPartySdkFactory } from '../../../../packages/party/src/sdk/createPartySdkFactory.js';

const OWNER = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq';
const HOLDER = 'bc1q9d4ywgfnd8h43da5tpcxcn6ajv590cg6d3tg6axemvljvt2k76zs50tv4q';

class LocalXChainSDK {
    constructor(options) {
        this.options = options;
        this.wallet = {};
        this.auth = {};
    }
}

function jsonResponse(body) {
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
}

describe('PartyWallet holder lists', () => {
    it('merges one address listed for balance, order escrow and dispenser escrow', async () => {
        const fetchMock = vi.fn(async () => jsonResponse({
            result: [
                { address: OWNER, quantity: 90000000000, quantity_normalized: '900.00000000', escrow: null },
                { address: OWNER, quantity: 500000000, quantity_normalized: '5.00000000', escrow: 'order' },
                { address: OWNER, quantity: 9000000000, quantity_normalized: '90.00000000', escrow: 'dispenser' },
                { address: HOLDER, quantity: 2000000000, quantity_normalized: '20.00000000', escrow: null },
            ],
            next_cursor: null,
            result_count: 4,
        }));
        vi.stubGlobal('fetch', fetchMock);
        try {
            const sdk = createPartySdkFactory(LocalXChainSDK)({ network: 'bitcoin-mainnet' });
            const holders = await sdk.getHolders('PWTOKEN');
            expect(holders.total).toBe(2);
            expect(holders.data.map((row) => [row.address, row.amount])).toEqual([
                [OWNER, '995'],
                [HOLDER, '20.00000000'],
            ]);
        } finally {
            vi.unstubAllGlobals();
        }
    });
});
