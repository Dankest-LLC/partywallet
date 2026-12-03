// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it, vi } from 'vitest';

const screenModules = import.meta.glob(
    '../../../packages/core/src/i18n/locales/{ar,es,ja,ko,pt-BR,ru,zh-CN}/screens/*.js',
    { eager: true, import: 'default' },
);

const locales = [
    {
        code: 'es',
        load: () => import(
            '../../../packages/core/src/i18n/locales/es/index.js?screen-namespaces-es'
        ),
    },
    {
        code: 'zh-CN',
        load: () => import(
            '../../../packages/core/src/i18n/locales/zh-CN/index.js?screen-namespaces-zh-CN'
        ),
    },
    {
        code: 'ja',
        load: () => import(
            '../../../packages/core/src/i18n/locales/ja/index.js?screen-namespaces-ja'
        ),
    },
    {
        code: 'ko',
        load: () => import(
            '../../../packages/core/src/i18n/locales/ko/index.js?screen-namespaces-ko'
        ),
    },
    {
        code: 'ru',
        load: () => import(
            '../../../packages/core/src/i18n/locales/ru/index.js?screen-namespaces-ru'
        ),
    },
    {
        code: 'pt-BR',
        load: () => import(
            '../../../packages/core/src/i18n/locales/pt-BR/index.js?screen-namespaces-pt-BR'
        ),
    },
    {
        code: 'ar',
        load: () => import(
            '../../../packages/core/src/i18n/locales/ar/index.js?screen-namespaces-ar'
        ),
        namedExport: 'ar',
    },
];

function screensFor(code) {
    return Object.entries(screenModules)
        .filter(([path]) => path.includes(`/locales/${code}/screens/`))
        .sort(([left], [right]) => left.localeCompare(right));
}

async function loadFresh(locale) {
    vi.resetModules();
    return locale.load();
}

describe('locale screen namespaces', () => {
    it.each(locales)(
        'loads a real $code screen file through its Vite index glob',
        async (locale) => {
            const [[, messages]] = screensFor(locale.code);
            const [key] = Object.keys(messages);
            const module = await loadFresh(locale);

            expect(module.default[key]).toBe(messages[key]);
            if (locale.namedExport) {
                expect(module[locale.namedExport][key]).toBe(messages[key]);
            }
        },
    );

    it('includes every key from every real locale screen file', async () => {
        for (const locale of locales) {
            const module = await loadFresh(locale);
            for (const [, messages] of screensFor(locale.code)) {
                for (const [key, value] of Object.entries(messages)) {
                    expect(module.default[key]).toBe(value);
                }
            }
        }
    });
});
