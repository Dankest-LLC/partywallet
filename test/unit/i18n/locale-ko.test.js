// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { parse, TYPE } from '@formatjs/icu-messageformat-parser';
import { afterEach, describe, expect, it } from 'vitest';

import {
    availableLocales,
    getLocale,
    setLocale,
    t,
} from '../../../packages/core/src/i18n/index.js';
import en from '../../../packages/core/src/i18n/locales/en/index.js';
import ko from '../../../packages/core/src/i18n/locales/ko/index.js';

const localeUnderTest = 'ko';
const latinFreeLocales = new Set(['ar', 'ja', 'ko', 'ru', 'zh-CN']);
const actionNames = new Set([
    'ADDRESS', 'AIRDROP', 'BATCH', 'BET', 'BROADCAST', 'CALLBACK', 'COINPAY',
    'COLLECT', 'DELEGATE', 'DEPLOY', 'DEPOSIT', 'DESTROY', 'DISPENSER',
    'DIVIDEND', 'EXECUTE', 'FILE', 'ISSUE', 'LINK', 'LIST', 'MESSAGE', 'MINT',
    'ORDER', 'PRICE', 'SEND', 'SLEEP', 'STAKE', 'SWAP', 'SWEEP', 'UNSTAKE',
    'VOTE', 'WITHDRAW', 'XBRIDGE',
]);
const staticTickers = new Set(['BTC', 'MYTOKEN', 'TICK1', 'TICK2', 'XCHAIN']);
const expectedNamespaces = [
    'accountPicker.js',
    'actionDetail.js',
    'actionWarnings.js',
    'actionsMenu.js',
    'addressDiscovery.js',
    'addressList.js',
    'addressPreferences.js',
    'adsNotice.js',
    'airdrop.js',
    'alerts.js',
    'backupReminder.js',
    'balanceList.js',
    'balances.js',
    'batch.js',
    'betCreate.js',
    'bridgeOrigin.js',
    'coSigner.js',
    'commandPalette.js',
    'common.js',
    'components.js',
    'composeMessage.js',
    'confirmStandard.js',
    'createOrder.js',
    'createWallet.js',
    'crossChainOrder.js',
    'crossChainSwap.js',
    'demo.js',
    'desktopUpdate.js',
    'dispenserExplorer.js',
    'dispenserForm.js',
    'errors.js',
    'execute.js',
    'extension.js',
    'firstPaint.js',
    'flows.js',
    'gatedPublish.js',
    'governance.js',
    'hardwareConnect.js',
].sort();

const englishNamespaceModules = import.meta.glob(
    [
        '../../../packages/core/src/i18n/locales/en/*.js',
        '!../../../packages/core/src/i18n/locales/en/index.js',
    ],
    { eager: true },
);
const koreanNamespaceModules = import.meta.glob(
    [
        '../../../packages/core/src/i18n/locales/ko/*.js',
        '!../../../packages/core/src/i18n/locales/ko/index.js',
    ],
    { eager: true },
);

function namespaceName(path) {
    return path.split('/').at(-1);
}

function modulesByName(modules) {
    return Object.fromEntries(
        Object.entries(modules).map(([path, module]) => [namespaceName(path), module.default]),
    );
}

const englishByName = modulesByName(englishNamespaceModules);
const koreanByName = modulesByName(koreanNamespaceModules);
const presentNamespaces = Object.keys(koreanByName).sort();
const translationEntries = presentNamespaces.flatMap((name) =>
    Object.entries(koreanByName[name] ?? {}).map(([key, korean]) => ({
        english: en[key],
        key,
        korean,
    })),
);

function icuStructure(message) {
    const canonicalize = (nodes) =>
        nodes
            .flatMap((node) => {
                if (node.type === TYPE.literal) return [];
                if (node.type === TYPE.pound) return [{ type: node.type }];
                if (node.type === TYPE.tag) {
                    return [{
                        type: node.type,
                        value: node.value,
                        children: canonicalize(node.children),
                    }];
                }

                const entry = { type: node.type, value: node.value };
                if (node.type === TYPE.select || node.type === TYPE.plural) {
                    entry.branches = Object.fromEntries(
                        Object.keys(node.options)
                            .sort()
                            .map((branch) => [branch, canonicalize(node.options[branch].value)]),
                    );
                    if (node.type === TYPE.plural) {
                        entry.offset = node.offset;
                        entry.pluralType = node.pluralType;
                    }
                }
                return [entry];
            })
            .sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));

    return canonicalize(parse(message));
}

function literalText(message) {
    const literals = [];
    const visit = (nodes) => {
        for (const node of nodes) {
            if (node.type === TYPE.literal) literals.push(node.value);
            if (node.type === TYPE.tag) visit(node.children);
            for (const option of Object.values(node.options ?? {})) visit(option.value);
        }
    };

    visit(parse(message));
    return literals.join(' ');
}

function withoutAllowedLiterals(message) {
    return literalText(message)
        .replace(/(?:https?|chrome):\/\/\S*/g, ' ')
        .replace(/(?:\*\.)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?/gi, ' ')
        .replace(/XChain Wallet|XChain/g, ' ')
        .replace(/[A-Z][A-Z0-9]*/g, (word) => (
            actionNames.has(word) || staticTickers.has(word) ? ' ' : word
        ));
}

function isTranslationExempt(message) {
    if (!/\p{L}/u.test(message)) return true;
    return !/[\p{L}\p{N}]/u.test(withoutAllowedLiterals(message));
}

function protectedIdentifiers(message) {
    return (literalText(message).match(/\b[A-Z][A-Z0-9]*\b/g) ?? [])
        .filter((word) => actionNames.has(word) || staticTickers.has(word))
        .sort();
}

function latinWords(message) {
    return withoutAllowedLiterals(message).match(/\p{Script=Latin}{3,}/gu) ?? [];
}

describe('Korean locale', () => {
    afterEach(async () => {
        await setLocale('en');
    });

    it('loads through locale discovery', async () => {
        expect(availableLocales()).toContain(localeUnderTest);
        await expect(setLocale(localeUnderTest)).resolves.toBe(localeUnderTest);
        expect(getLocale()).toBe(localeUnderTest);
        expect(t('common.back')).toBe(ko['common.back']);
    });

    it('contains every namespace assigned to this translation part', () => {
        const missing = expectedNamespaces.filter((name) => !Object.hasOwn(koreanByName, name));
        expect(missing).toEqual([]);
    });

    it('has zero missing or extra keys in every present namespace', () => {
        const mismatches = presentNamespaces.flatMap((name) => {
            const englishKeys = Object.keys(englishByName[name] ?? {}).sort();
            const koreanKeys = Object.keys(koreanByName[name] ?? {}).sort();
            return JSON.stringify(koreanKeys) === JSON.stringify(englishKeys) ? [] : [name];
        });

        expect(mismatches).toEqual([]);
    });

    it('has no empty namespace file where English is non-empty', () => {
        const empty = presentNamespaces.filter((name) => (
            Object.keys(englishByName[name] ?? {}).length > 0
            && Object.keys(koreanByName[name] ?? {}).length === 0
        ));

        expect(empty).toEqual([]);
    });

    it('keeps every ICU argument type, selector, and branch key', () => {
        const mismatches = translationEntries.flatMap(({ english, key, korean }) => (
            JSON.stringify(icuStructure(korean)) === JSON.stringify(icuStructure(english))
                ? []
                : [key]
        ));

        expect(mismatches).toEqual([]);
    });

    it('keeps tickers and SDK action identifiers unchanged', () => {
        const mismatches = translationEntries.flatMap(({ english, key, korean }) => (
            JSON.stringify(protectedIdentifiers(korean))
                === JSON.stringify(protectedIdentifiers(english))
                ? []
                : [key]
        ));

        expect(mismatches).toEqual([]);
    });

    it('has no empty translation for non-empty English copy', () => {
        const empty = translationEntries.flatMap(({ english, key, korean }) => (
            english.trim() !== '' && (typeof korean !== 'string' || korean.trim() === '')
                ? [key]
                : []
        ));

        expect(empty).toEqual([]);
    });

    it('is translated rather than copied from English', () => {
        const eligible = translationEntries.filter(({ english }) => !isTranslationExempt(english));
        const unchanged = eligible.filter(({ english, korean }) => korean === english);
        const unchangedRatio = unchanged.length / eligible.length;
        const examples = unchanged.slice(0, 20).map(({ key }) => key).join(', ');

        expect(
            unchangedRatio,
            `${unchanged.length}/${eligible.length} unchanged eligible values; examples: ${examples}`,
        ).toBeLessThan(0.05);
    });

    it('rejects Latin-letter words for every locale that requires a non-Latin script', () => {
        expect([...latinFreeLocales].sort()).toEqual(['ar', 'ja', 'ko', 'ru', 'zh-CN']);
        if (!latinFreeLocales.has(localeUnderTest)) return;

        const untranslated = translationEntries.flatMap(({ key, korean }) => {
            const words = latinWords(korean);
            return words.length === 0 ? [] : [`${key}: ${words.join(', ')}`];
        });

        expect(untranslated).toEqual([]);
    });
});
