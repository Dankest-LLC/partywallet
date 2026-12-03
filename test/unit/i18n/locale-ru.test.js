// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { parse, TYPE } from '@formatjs/icu-messageformat-parser';
import { createRequire } from 'node:module';
import { afterAll, describe, expect, it } from 'vitest';

import {
    availableLocales,
    getLocale,
    setLocale,
    t,
} from '../../../packages/core/src/i18n/index.js';
import en from '../../../packages/core/src/i18n/locales/en/index.js';
import ru from '../../../packages/core/src/i18n/locales/ru/index.js';

const localeUnderTest = 'ru';
const require = createRequire(import.meta.url);
const sdkActionNames = new Set(Object.keys(require('xchain-sdk/src/protocol/formats.js')));
const translatedUiLabels = new Set([
    'BUY', 'SELL', 'NEW', 'ALL', 'MAX', 'MIN', 'ON', 'OFF', 'OK', 'YES', 'NO',
    'LIVE', 'BETA', 'FREE', 'SOON', 'HOT', 'TOP', 'OPEN', 'CLOSED', 'PAID',
    'DUE', 'SENT', 'FAILED', 'PENDING',
]);
const protectedNames = [
    'Apple Watch', 'BarcodeDetector', 'Counterparty', 'Counterwallet', 'DevTools',
    'FreeWallet', 'PartyWallet', 'Replace-by-Fee', 'getUserMedia',
    'Android', 'Chromium', 'Forkcoin', 'Mainnet', 'Regtest', 'Taproot', 'Testnet',
    'DeFi', 'iOS', 'localhost', 'Tile', 'xchain-wallet',
    'CoinGecko', 'Trezor', 'Ledger', 'Chrome', 'Apple', 'Google', 'Tor',
    'Cloudflare', 'Brave', 'Edge', 'Firefox', 'Safari', 'Sparrow', 'Coldcard',
    'SeedSigner', 'Keystone', 'Bitcoin', 'Litecoin', 'Dogecoin', 'Stax', 'Nano',
    'Safe 3', 'Safe 5', 'Model T', 'Model One', 'Nano S Plus', 'Nano X', 'Flex',
    'Trezor Suite', 'Ledger Live', 'Trezor Connect',
    'WebHID', 'WebUSB', 'MetaMask', 'XChain Platform', 'XChain Wallet', 'XChain', 'BBQr',
    'Punycode', 'JavaScript',
    'App Store', 'Chrome Web Store', 'Firefox Add-ons', 'Google Play', 'Mac App Store', 'Microsoft Edge Add-ons', 'Microsoft Store', 'Snap Store',
].sort((left, right) => right.length - left.length);

const englishNamespaceModules = import.meta.glob(
    [
        '../../../packages/core/src/i18n/locales/en/*.js',
        '!../../../packages/core/src/i18n/locales/en/index.js',
    ],
    { eager: true, import: 'default' },
);
const russianNamespaceModules = import.meta.glob(
    [
        '../../../packages/core/src/i18n/locales/ru/*.js',
        '!../../../packages/core/src/i18n/locales/ru/index.js',
    ],
    { eager: true, import: 'default' },
);

function namespaceName(path) {
    return path.split('/').at(-1);
}

function modulesByName(modules) {
    return Object.fromEntries(
        Object.entries(modules).map(([path, messages]) => [namespaceName(path), messages]),
    );
}

const englishByName = modulesByName(englishNamespaceModules);
const russianByName = modulesByName(russianNamespaceModules);
const translationEntries = Object.entries(russianByName).flatMap(([name, messages]) =>
    Object.entries(messages).flatMap(([key, russian]) => (
        typeof englishByName[name]?.[key] === 'string'
            ? [{ english: englishByName[name][key], russian, key }]
            : []
    )),
);
function icuContract(message) {
    const argumentsAndTypes = [];
    const selectors = [];
    const visit = (nodes) => {
        for (const node of nodes) {
            if (node.type >= TYPE.argument && node.type <= TYPE.plural) {
                const type = node.type === TYPE.plural
                    ? `${node.type}:${node.pluralType}`
                    : String(node.type);
                argumentsAndTypes.push(`${node.value}:${type}`);
            }
            if (node.type === TYPE.select || node.type === TYPE.plural) {
                selectors.push(`${node.value}:${Object.keys(node.options).sort().join(',')}`);
                for (const option of Object.values(node.options)) visit(option.value);
            }
            if (node.children) visit(node.children);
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
    const visit = (nodes) => {
        for (const node of nodes) {
            if (node.type === TYPE.literal) literals.push(node.value);
            for (const option of Object.values(node.options ?? {})) visit(option.value);
            if (node.children) visit(node.children);
        }
    };
    visit(parse(message, { ignoreTag: true }));
    return literals.join(' ');
}

function allCapitalTokens(message) {
    return (literalText(message).match(/\b[A-Z][A-Z0-9]{1,}\b/gu) ?? [])
        .filter((token) => !translatedUiLabels.has(token));
}

function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

function removeAllowedLatin(russian, english) {
    const englishCaps = new Set(allCapitalTokens(english));
    let text = literalText(russian)
        .replace(/\b[a-z][a-z0-9+.-]*:(?:\/\/)?[^\s]*/giu, ' ')
        .replace(/\bwww\.[^\s]+/giu, ' ')
        .replace(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?/giu, ' ')
        .replace(/#[A-F0-9]{3,8}\b/gu, ' ');
    for (const name of protectedNames) {
        text = text.replace(new RegExp(escapeRegExp(name), 'giu'), ' ');
    }
    text = text.replace(/\b[A-Z][A-Z0-9]*\b/gu, (token) => (
        sdkActionNames.has(token)
        || /^[A-Z][A-Z0-9]{1,5}$/u.test(token)
        || englishCaps.has(token)
            ? ' '
            : token
    ));
    return text;
}

function requiresTranslation(message) {
    let text = literalText(message)
        .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s]*/giu, ' ')
        .replace(/\bwww\.[^\s]+/giu, ' ')
        .replace(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?/giu, ' ');
    for (const name of protectedNames) {
        text = text.replace(new RegExp(escapeRegExp(name), 'gu'), ' ');
    }
    text = text.replace(/\b[A-Z][A-Z0-9]*\b/gu, (token) => (
        sdkActionNames.has(token) || /^[A-Z0-9]{2,}$/u.test(token) ? ' ' : token
    ));
    return /\p{L}/u.test(text);
}

afterAll(async () => {
    await setLocale('en');
});

describe('Russian locale', () => {
    it('loads through locale discovery', async () => {
        expect(availableLocales()).toContain(localeUnderTest);
        await expect(setLocale(localeUnderTest)).resolves.toBe(localeUnderTest);
        expect(getLocale()).toBe(localeUnderTest);
        expect(t('common.back')).toBe(ru['common.back']);
    });

    it('has no extra keys or empty namespace files', () => {
        const problems = Object.entries(russianByName).flatMap(([name, messages]) => {
            const englishMessages = englishByName[name];
            if (!englishMessages || Object.keys(englishMessages).length === 0) {
                return [`${name}: missing or empty English namespace`];
            }
            if (!messages || Object.keys(messages).length === 0) {
                return [`${name}: empty Russian namespace`];
            }
            const englishKeys = new Set(Object.keys(englishMessages));
            return Object.keys(messages)
                .filter((key) => !englishKeys.has(key))
                .map((key) => `${name}: ${key}`);
        });
        expect(problems).toEqual([]);
    });

    it('keeps every ICU argument type, selector and branch key', () => {
        const mismatches = translationEntries
            .filter(({ english, russian }) => (
                JSON.stringify(icuContract(english)) !== JSON.stringify(icuContract(russian))
            ))
            .map(({ key }) => key);
        expect(mismatches).toEqual([]);
    });

    it('has no empty value where English has text', () => {
        const empty = translationEntries
            .filter(({ english, russian }) => english.trim() && !russian.trim())
            .map(({ key }) => key);
        expect(empty).toEqual([]);
    });

    it('leaves fewer than 5 percent of eligible values equal to English', () => {
        const eligible = translationEntries.filter(({ english }) => requiresTranslation(english));
        const equal = eligible.filter(({ english, russian }) => english === russian);
        expect(equal.length / eligible.length).toBeLessThan(0.05);
    });

    it('contains no unapproved Latin-letter word', () => {
        const problems = translationEntries.flatMap(({ english, russian, key }) => {
            const words = removeAllowedLatin(russian, english).match(/[A-Za-z]{3,}/gu) ?? [];
            return words.map((word) => `${key}: ${word}`);
        });
        expect(problems).toEqual([]);
    });

    it('preserves brands, product names and all-capital Latin tokens', () => {
        const problems = translationEntries.flatMap(({ english, russian, key }) => {
            const expected = [
                ...protectedNames.filter((name) => english.includes(name)),
                ...allCapitalTokens(english),
            ];
            return [...new Set(expected)]
                .filter((name) => !russian.includes(name))
                .map((name) => `${key}: ${name}`);
        });
        expect(problems).toEqual([]);
    });
});
