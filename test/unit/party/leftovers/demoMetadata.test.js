// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';

import exampleTis from '../../../../packages/core/src/flows/demoExampleTis.json' with { type: 'json' };
import { partyDemoTokenInfoMap } from '../../../../packages/party/src/demo/tokenInfo.js';

describe('PartyWallet demo token metadata', () => {
    it('brands visible copy and derives sample links from Tokenscan', () => {
        const upstream = Object.freeze({
            EXAMPLE: Object.freeze({
                description: 'XChain reference token',
                website: 'https://www.xchain.io',
                tis: Object.freeze({
                    websites: Object.freeze([
                        'https://docs.xchain.io',
                        'https://explorer.xchain.io/asset/EXAMPLE',
                    ]),
                }),
            }),
        });

        const branded = partyDemoTokenInfoMap(upstream);

        expect(branded.EXAMPLE).toEqual({
            description: 'PartyWallet reference token',
            website: 'https://cp20.tokenscan.io/asset/EXAMPLE',
            tis: {
                websites: [
                    'https://cp20.tokenscan.io/asset/EXAMPLE',
                    'https://cp20.tokenscan.io/asset/EXAMPLE',
                ],
            },
        });
        expect(JSON.stringify(branded)).not.toMatch(/xchain(?:\.io)?/i);
        expect(upstream.EXAMPLE.website).toBe('https://www.xchain.io');
    });

    it('uses the Dogeparty explorer for Dogecoin demo metadata', () => {
        const branded = partyDemoTokenInfoMap({
            DOGINAL: { website: 'https://xchain.io' },
        });

        expect(branded.DOGINAL.website).toBe('https://dogeparty.tokenscan.io/asset/DOGINAL');
    });

    it('sanitizes every upstream link and product name in the imported sample', () => {
        const branded = partyDemoTokenInfoMap({ EXAMPLE: { tis: exampleTis } });
        const serialized = JSON.stringify(branded.EXAMPLE.tis);

        expect(serialized).not.toMatch(/xchain(?:\.io)?/i);
        expect(branded.EXAMPLE.tis.description).toContain('PartyWallet Token Information Standard');
        expect(branded.EXAMPLE.tis.website).toBe('https://cp20.tokenscan.io/asset/EXAMPLE');
    });
});
