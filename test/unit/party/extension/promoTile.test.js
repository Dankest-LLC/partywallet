// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
    PARTY_PROMO_TILE_HEIGHT,
    PARTY_PROMO_TILE_WIDTH,
    partyPromoTileSvg,
    renderPartyPromoTile,
} from '../../../../packages/party/src/extension/promoTile.js';

describe('PartyWallet extension promo tile', () => {
    it('renders deterministically at the Chrome Web Store dimensions', async () => {
        const first = await renderPartyPromoTile();
        const second = await renderPartyPromoTile();
        const metadata = await sharp(first).metadata();

        expect(first.equals(second)).toBe(true);
        expect(metadata.width).toBe(PARTY_PROMO_TILE_WIDTH);
        expect(metadata.height).toBe(PARTY_PROMO_TILE_HEIGHT);
        expect(metadata.format).toBe('png');
    });

    it('keeps the SVG source PartyWallet-specific', async () => {
        const svg = await partyPromoTileSvg();

        expect(svg).toContain('PartyWallet');
        expect(svg).toContain('Counterparty and');
        expect(svg).toContain('Dogeparty in one wallet');
        expect(svg).toContain('Open source. Non-custodial. Only you hold the keys.');
        for (const tick of ['BTC', 'XCP', 'DOGE', 'XDP']) {
            expect(svg).toContain(`aria-label="${tick}"`);
        }
        expect(svg).not.toMatch(/xchain/i);
        expect(svg).not.toMatch(/litecoin/i);
    });
});
