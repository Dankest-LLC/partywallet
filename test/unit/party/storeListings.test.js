// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const listingDirectory = join(process.cwd(), 'docs', 'party', 'store-listings');
const expectedFiles = [
    'apple-app-store.md',
    'chrome-web-store.md',
    'google-play.md',
    'microsoft-store.md',
    'snap-store.md',
];

const commonFields = ['fullDescription', 'category', 'supportUrl', 'privacyUrl', 'contact', 'publisher'];

function characterCount(value) {
    return [...value].length;
}

function field(source, name) {
    const start = `<!-- listing:${name}:start -->`;
    const end = `<!-- listing:${name}:end -->`;
    const startIndex = source.indexOf(start);
    const endIndex = source.indexOf(end);
    expect(startIndex, `${name} start marker`).toBeGreaterThanOrEqual(0);
    expect(endIndex, `${name} end marker`).toBeGreaterThan(startIndex);
    return source.slice(startIndex + start.length, endIndex).trim();
}

function expectWithin(source, name, limit) {
    const count = characterCount(field(source, name));
    expect(count, `${name} is present`).toBeGreaterThan(0);
    expect(count, `${name} character limit`).toBeLessThanOrEqual(limit);
}

function withoutUrls(source) {
    return source
        .replace('// PartyWallet fork layer (not part of upstream xchain-wallet).', '')
        .replaceAll(/`[^`]*`/g, '')
        .replaceAll(/https?:\/\/[^\s`]+/g, '');
}

describe('PartyWallet store listings', () => {
    const files = readdirSync(listingDirectory).filter((name) => name.endsWith('.md')).sort();

    it('has exactly one listing file for every store', () => {
        expect(files).toEqual(expectedFiles);
    });

    for (const fileName of expectedFiles) {
        const source = readFileSync(join(listingDirectory, fileName), 'utf8');

        it(`${fileName} has common metadata and no inherited product branding`, () => {
            for (const name of commonFields) expect(field(source, name)).not.toBe('');
            expect(field(source, 'supportUrl')).toBe('https://partywallet.io/support/');
            expect(field(source, 'privacyUrl')).toBe('https://partywallet.io/privacy/');
            expect(field(source, 'contact')).toBe('support@partywallet.io');
            expect(field(source, 'publisher')).toBe('Dankest, LLC');
            expect(withoutUrls(source)).not.toMatch(/\bXChain\b/i);
        });
    }

    it('keeps Chrome fields within their limits', () => {
        const source = readFileSync(join(listingDirectory, 'chrome-web-store.md'), 'utf8');
        expectWithin(source, 'name', 75);
        expectWithin(source, 'summary', 132);
    });

    it('keeps App Store fields within their limits', () => {
        const source = readFileSync(join(listingDirectory, 'apple-app-store.md'), 'utf8');
        expectWithin(source, 'name', 30);
        expectWithin(source, 'subtitle', 30);
        expectWithin(source, 'promotionalText', 170);
        expectWithin(source, 'keywords', 100);
    });

    it('keeps Google Play fields within their limits', () => {
        const source = readFileSync(join(listingDirectory, 'google-play.md'), 'utf8');
        expectWithin(source, 'title', 30);
        expectWithin(source, 'shortDescription', 80);
        expectWithin(source, 'fullDescription', 4000);
    });

    it('keeps Microsoft Store copy and features within their limits', () => {
        const source = readFileSync(join(listingDirectory, 'microsoft-store.md'), 'utf8');
        expectWithin(source, 'fullDescription', 10000);
        const features = [...source.matchAll(/<!-- listing:(feature\d+):start -->/g)].map((match) => match[1]);
        expect(features.length).toBeGreaterThan(0);
        expect(features.length).toBeLessThanOrEqual(7);
        for (const name of features) expectWithin(source, name, 200);
    });

    it('keeps the Snap summary within its limit', () => {
        const source = readFileSync(join(listingDirectory, 'snap-store.md'), 'utf8');
        expectWithin(source, 'summary', 78);
    });
});
