// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { parse, TYPE } from '@formatjs/icu-messageformat-parser';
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

const SDK_ACTION_NAMES = new Set([
    'ADDRESS', 'AIRDROP', 'BATCH', 'BET', 'BROADCAST', 'CALLBACK', 'COINPAY', 'COLLECT',
    'DELEGATE', 'DEPLOY', 'DEPOSIT', 'DESTROY', 'DISPENSER', 'DIVIDEND', 'EXECUTE',
    'FILE', 'ISSUE', 'LINK', 'LIST', 'MESSAGE', 'MINT', 'ORDER', 'PRICE', 'SEND',
    'SLEEP', 'STAKE', 'SWAP', 'SWEEP', 'UNSTAKE', 'VOTE', 'WITHDRAW', 'XBRIDGE',
]);
const UI_COPY_IDENTIFIERS = new Set(['BUY', 'MAX', 'NEW', 'SELL']);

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

function icuContract(message) {
    const argumentsAndTypes = [];
    const selectors = [];
    const visit = (elements) => {
        for (const element of elements) {
            if (element.type >= TYPE.argument && element.type <= TYPE.plural) {
                const argumentType = element.type === TYPE.plural
                    ? `${element.type}:${element.pluralType}`
                    : element.type;
                argumentsAndTypes.push(`${element.value}:${argumentType}`);
            }
            if (element.type === TYPE.select || element.type === TYPE.plural) {
                selectors.push(`${element.value}:${Object.keys(element.options).sort().join(',')}`);
                for (const option of Object.values(element.options)) visit(option.value);
            }
            if (element.children) visit(element.children);
        }
    };
    visit(parse(message, { ignoreTag: true }));
    return {
        argumentsAndTypes: argumentsAndTypes.sort(),
        selectors: selectors.sort(),
    };
}

function literalText(message) {
    const literals = [];
    const visit = (elements) => {
        for (const element of elements) {
            if (element.type === TYPE.literal) literals.push(element.value);
            for (const option of Object.values(element.options ?? {})) visit(option.value);
            if (element.children) visit(element.children);
        }
    };
    visit(parse(message, { ignoreTag: true }));
    return literals.join(' ');
}

function withoutAllowedNames(text) {
    return text
        .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s]*/giu, ' ')
        .replace(/\bwww\.[^\s]+/giu, ' ')
        .replace(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?/giu, ' ')
        .replace(/\bXChain Wallet\b/gu, ' ')
        .replace(/\bXChain\b/gu, ' ');
}

function isIdentifier(word) {
    return SDK_ACTION_NAMES.has(word)
        || UI_COPY_IDENTIFIERS.has(word)
        || /^[A-Z0-9]+$/u.test(word);
}

function requiresTranslation(value) {
    const rest = withoutAllowedNames(value)
        .replace(/\{[^{}]+\}/gu, ' ')
        .replace(/\b[A-Z][A-Z0-9]*\b/gu, ' ');
    return /\p{L}/u.test(rest);
}

const translationKeys = Object.keys(ar).filter((key) => typeof en[key] === 'string');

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

    it('has no namespace file absent from English', () => {
        const englishNamespaces = new Set(namespaceNames(enNamespaces));
        const extra = namespaceNames(arNamespaces).filter((name) => !englishNamespaces.has(name));
        expect(extra).toEqual([]);
    });

    it('has no extra keys against the current English dictionary', () => {
        const extra = Object.keys(ar).filter((key) => typeof en[key] !== 'string');
        expect(extra).toEqual([]);
    });

    it('keeps every ICU placeholder', () => {
        const mismatches = translationKeys.filter((key) => (
            JSON.stringify(placeholderNames(ar[key], 'ar'))
            !== JSON.stringify(placeholderNames(en[key], 'en'))
        ));
        expect(mismatches).toEqual([]);
    });

    it('keeps the ICU argument types, selectors and branch keys', () => {
        const ordinaryTypes = [
            '{value}',
            '{value, number}',
            '{value, date}',
            '{value, time}',
        ].map((message) => JSON.stringify(icuContract(message).argumentsAndTypes));
        expect(new Set(ordinaryTypes).size).toBe(ordinaryTypes.length);

        const mismatches = translationKeys.filter((key) => (
            JSON.stringify(icuContract(ar[key])) !== JSON.stringify(icuContract(en[key]))
        ));
        expect(mismatches).toEqual([]);
    });

    it('has no empty value where English has text', () => {
        const empty = translationKeys.filter((key) => en[key].trim() && !ar[key].trim());
        expect(empty).toEqual([]);
    });

    it('leaves under 5 percent of values equal to English', () => {
        const translatedValues = translationKeys.filter((key) => requiresTranslation(en[key]));
        const equalValues = translatedValues.filter((key) => ar[key] === en[key]);
        expect(equalValues.length / translatedValues.length).toBeLessThan(0.05);
    });

    it('leaves no Latin-letter word outside the allowed identifiers', () => {
        const problems = Object.keys(ar).flatMap((key) => {
            const words = withoutAllowedNames(literalText(ar[key])).match(/[A-Za-z][A-Za-z0-9]*/gu) ?? [];
            return words
                .filter((word) => word.length >= 3 && !isIdentifier(word))
                .map((word) => `${key}: ${word}`);
        });
        expect(problems).toEqual([]);
    });
});
