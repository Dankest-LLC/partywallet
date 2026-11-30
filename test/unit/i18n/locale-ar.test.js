// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { IntlMessageFormat } from 'intl-messageformat';
import { afterAll, describe, expect, it } from 'vitest';

import {
    availableLocales,
    getDirection,
    getLocale,
    setLocale,
    t,
} from '../../../packages/core/src/i18n/index.js';
import ar from '../../../packages/core/src/i18n/locales/ar/index.js';
import en from '../../../packages/core/src/i18n/locales/en/index.js';

const arNamespaces = import.meta.glob(
    ['../../../packages/core/src/i18n/locales/ar/*.js', '!../../../packages/core/src/i18n/locales/ar/index.js'],
);
const enNamespaces = import.meta.glob(
    ['../../../packages/core/src/i18n/locales/en/*.js', '!../../../packages/core/src/i18n/locales/en/index.js'],
);

function namespaceNames(modules) {
    return Object.keys(modules).map((file) => file.slice(file.lastIndexOf('/') + 1)).sort();
}

function placeholderNames(message, locale) {
    const names = [];
    const visit = (elements) => {
        for (const element of elements) {
            if (element.type >= 1 && element.type <= 6) names.push(element.value);
            for (const option of Object.values(element.options ?? {})) visit(option.value);
            if (element.children) visit(element.children);
        }
    };
    visit(new IntlMessageFormat(message, locale).getAst());
    return names.sort();
}

afterAll(async () => {
    await setLocale('en');
});

describe('Arabic locale', () => {
    it('loads through locale discovery as right-to-left copy', async () => {
        expect(availableLocales()).toContain('ar');
        await expect(setLocale('ar')).resolves.toBe('ar');
        expect(getLocale()).toBe('ar');
        expect(getDirection()).toBe('rtl');
        expect(t('common.cancel')).toBe(ar['common.cancel']);
    });

    it('mirrors every English namespace file', () => {
        expect(namespaceNames(arNamespaces)).toEqual(namespaceNames(enNamespaces));
    });

    it('has zero missing or extra keys against the current English dictionary', () => {
        const missing = Object.keys(en).filter((key) => typeof ar[key] !== 'string');
        const extra = Object.keys(ar).filter((key) => typeof en[key] !== 'string');
        expect({ missing, extra }).toEqual({ missing: [], extra: [] });
    });

    it('keeps every ICU placeholder', () => {
        const mismatches = Object.keys(en).filter((key) => (
            JSON.stringify(placeholderNames(ar[key], 'ar'))
            !== JSON.stringify(placeholderNames(en[key], 'en'))
        ));
        expect(mismatches).toEqual([]);
    });
});
