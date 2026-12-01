// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

export const PARTY_PROMO_TILE_WIDTH = 440;
export const PARTY_PROMO_TILE_HEIGHT = 280;

function brandingImagePath(filename) {
    return path.resolve(import.meta.dirname, '../../../core/src/branding/images', filename);
}

const PARTY_MARK_PATH = brandingImagePath('partywallet-mark-1024.png');
const BTC_ICON_PATH = brandingImagePath('bitcoin-mainnet-500.png');
const DOGE_ICON_PATH = brandingImagePath('dogecoin-mainnet-500.png');

async function pngDataUrl(filePath) {
    const bytes = await readFile(filePath);
    return `data:image/png;base64,${bytes.toString('base64')}`;
}

/** Build the reviewable SVG source for the Chrome Web Store promo tile. */
export async function partyPromoTileSvg() {
    const [partyMark, btcIcon, dogeIcon] = await Promise.all([
        pngDataUrl(PARTY_MARK_PATH),
        pngDataUrl(BTC_ICON_PATH),
        pngDataUrl(DOGE_ICON_PATH),
    ]);

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${PARTY_PROMO_TILE_WIDTH}" height="${PARTY_PROMO_TILE_HEIGHT}" viewBox="0 0 ${PARTY_PROMO_TILE_WIDTH} ${PARTY_PROMO_TILE_HEIGHT}">
<defs>
  <linearGradient id="background" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#FFFFFF"/>
    <stop offset="1" stop-color="#EAF3FA"/>
  </linearGradient>
  <linearGradient id="accent" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#428BCA"/>
    <stop offset="1" stop-color="#7B2C8F"/>
  </linearGradient>
  <linearGradient id="xcp" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#E7473C"/>
    <stop offset="1" stop-color="#7F1D1D"/>
  </linearGradient>
  <linearGradient id="xdp" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#EAB308"/>
    <stop offset="1" stop-color="#92400E"/>
  </linearGradient>
  <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
    <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#0F172A" flood-opacity="0.18"/>
  </filter>
</defs>
<rect width="440" height="280" rx="18" fill="url(#background)"/>
<path d="M295 0H440V280H348C378 241 383 194 358 151C336 112 305 72 295 0Z" fill="url(#accent)" opacity="0.12"/>
<circle cx="422" cy="18" r="88" fill="#428BCA" opacity="0.08"/>
<image href="${partyMark}" x="22" y="17" width="72" height="72" preserveAspectRatio="xMidYMid meet"/>
<text x="99" y="55" font-family="Arial,Helvetica,sans-serif" font-size="27" font-weight="700" fill="#0F172A">PartyWallet</text>
<rect x="100" y="65" width="116" height="4" rx="2" fill="url(#accent)"/>
<text x="27" y="118" font-family="Arial,Helvetica,sans-serif" font-size="21" font-weight="700" fill="#0F172A">Counterparty and</text>
<text x="27" y="144" font-family="Arial,Helvetica,sans-serif" font-size="21" font-weight="700" fill="#0F172A">Dogeparty in one wallet</text>
<g aria-label="Open source. Non-custodial. Only you hold the keys.">
  <text x="27" y="225" font-family="Arial,Helvetica,sans-serif" font-size="13.5" font-weight="600" fill="#334155">Open source. Non-custodial.</text>
  <text x="27" y="246" font-family="Arial,Helvetica,sans-serif" font-size="13.5" font-weight="600" fill="#334155">Only you hold the keys.</text>
</g>
<g filter="url(#shadow)">
  <g aria-label="BTC">
    <circle cx="334" cy="75" r="34" fill="#FFFFFF"/>
    <image href="${btcIcon}" x="304" y="45" width="60" height="60" preserveAspectRatio="xMidYMid meet"/>
  </g>
  <g aria-label="XCP">
    <circle cx="397" cy="112" r="29" fill="url(#xcp)" stroke="#FFFFFF" stroke-width="4"/>
    <text x="397" y="118" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="14" font-weight="800" fill="#FFFFFF">XCP</text>
  </g>
  <g aria-label="DOGE">
    <circle cx="329" cy="170" r="33" fill="#FFFFFF"/>
    <image href="${dogeIcon}" x="300" y="141" width="58" height="58" preserveAspectRatio="xMidYMid meet"/>
  </g>
  <g aria-label="XDP">
    <circle cx="393" cy="207" r="29" fill="url(#xdp)" stroke="#FFFFFF" stroke-width="4"/>
    <text x="393" y="213" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="14" font-weight="800" fill="#FFFFFF">XDP</text>
  </g>
</g>
</svg>`;
}

/** Render the PartyWallet promo tile to deterministic PNG bytes. */
export async function renderPartyPromoTile() {
    return sharp(Buffer.from(await partyPromoTileSvg()))
        .png({ compressionLevel: 9, adaptiveFiltering: false })
        .toBuffer();
}

/** Write the PartyWallet promo tile to the capture script's output path. */
export async function writePartyPromoTile(outPath) {
    await writeFile(outPath, await renderPartyPromoTile());
}
