// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { dismissIntroCarousel, expect, test, unlockedShell } from '../../fixtures/wallet.js';
import { enterDemoWallet } from '../../fixtures/responsive.js';
import { collectVisibleTexts } from '../../fixtures/visibleTexts.js';
import {
    loadEnglishDictionary,
    loadLocaleDictionary,
} from '../../fixtures/localeDictionaries.js';
import { LAUNCH_LANGUAGE_CODES, switchWalletLanguage } from '../../fixtures/walletLanguage.js';
import {
    MENU_WALK_SKIP,
    openWalletMenuView,
    visibleWalletMenuViewIds,
} from '../../fixtures/walletMenuViews.js';
import { findEnglishFallbacks } from '../../../../tools/i18n/route-fallback-check.mjs';

test.use({ viewport: { width: 360, height: 800 } });

const requested = (process.env.LOCALES ?? '')
    .split(',')
    .map((code) => code.trim())
    .filter(Boolean);
const codes = requested.length > 0 ? requested : [...LAUNCH_LANGUAGE_CODES];

async function visibleTexts(page) {
    return page.evaluate(
        `(${collectVisibleTexts.toString()})(document.body)`,
    );
}

for (const code of codes) {
    test(`no English fallback in any wallet menu view in ${code}`, async ({ page }) => {
        test.setTimeout(300_000);
        const english = await loadEnglishDictionary();
        const translated = await loadLocaleDictionary(code);
        expect(translated, `locale ${code} exists`).not.toBeNull();
        const openMenuLabel = translated['walletMenu.openMenu'];
        expect(openMenuLabel).toBeTruthy();

        await enterDemoWallet(page, { dismissIntroCarousel, expect, unlockedShell });
        await switchWalletLanguage(page, code);

        const ids = (await visibleWalletMenuViewIds(page, { openMenuLabel }))
            .filter((id) => !MENU_WALK_SKIP.includes(id));
        const failures = [];

        for (const id of ids) {
            await openWalletMenuView(page, id, { openMenuLabel });
            await page.waitForLoadState('networkidle').catch(() => {});
            const texts = await visibleTexts(page);
            for (const { text, keys } of findEnglishFallbacks({ texts, english, translated })) {
                failures.push(`${code} / ${id}: "${text}" (${keys.join(', ')})`);
            }
        }

        expect(failures, failures.join('\n')).toEqual([]);
    });
}
