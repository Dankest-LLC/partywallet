// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
    PROBLEM_REPORT_URL,
    PROJECT_URL,
    SOURCE_FILE_BASE,
} from '../../../../packages/core/src/branding/branding.js';
import { brandEnglishMessages } from '../../../../packages/party/src/brand/english.js';
import { linkHandoffModel } from '../../../../packages/web/src/routes/linkHandoffModel.js';

describe('PartyWallet visible external links', () => {
    it('keeps handoff, source, and support actions off upstream hosts', () => {
        expect(linkHandoffModel('uri=xchain%3ABTC%2Fsend')).toMatchObject({
            getHref: PROJECT_URL,
        });
        expect([PROJECT_URL, PROBLEM_REPORT_URL, SOURCE_FILE_BASE].every(
            (url) => !new URL(url).hostname.endsWith('xchain.io'),
        )).toBe(true);
    });

    it('removes the upstream documentation host from rendered English copy', () => {
        expect(brandEnglishMessages({
            update: 'See docs.xchain.io for release verification steps.',
        })).toEqual({
            update: 'See partywallet.io for release verification steps.',
        });
    });

    it.each([
        'packages/core/src/shared/components/LearnNote.jsx',
        'packages/core/src/shared/components/settings/AboutSection.jsx',
        'packages/core/src/shared/components/ExplorerFavicon.jsx',
    ])('routes the visible seam in %s through brand constants', (path) => {
        const source = readFileSync(path, 'utf8');

        expect(source).toContain('PartyWallet fork seam:');
        expect(source).not.toMatch(/https?:\/\/[^'"\s]*xchain\.io/i);
    });
});
