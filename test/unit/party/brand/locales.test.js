// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { afterEach, describe, expect, it } from 'vitest';

import { DICTIONARIES } from '../../../../packages/core/src/i18n/store.js';
import { registerLocale, setLocale } from '../../../../packages/core/src/i18n/index.js';
import ar from '../../../../packages/core/src/i18n/locales/ar/index.js';
import en from '../../../../packages/core/src/i18n/locales/en/index.js';
import es from '../../../../packages/core/src/i18n/locales/es/index.js';
import ja from '../../../../packages/core/src/i18n/locales/ja/index.js';
import ko from '../../../../packages/core/src/i18n/locales/ko/index.js';
import ptBR from '../../../../packages/core/src/i18n/locales/pt-BR/index.js';
import pseudoRtl from '../../../../packages/core/src/i18n/locales/pseudo-rtl/index.js';
import ru from '../../../../packages/core/src/i18n/locales/ru/index.js';
import zhCN from '../../../../packages/core/src/i18n/locales/zh-CN/index.js';
import { brandEnglishMessages } from '../../../../packages/party/src/brand/english.js';
import {
    LOCALE_MESSAGE_OVERRIDES,
    LOCALIZED_OVERRIDE_KEYS,
    PARTY_FORK_MESSAGES,
    PARTY_FORK_TRANSLATIONS,
    PSEUDO_RTL_MESSAGE_OVERRIDES,
} from '../../../../packages/party/src/brand/locales.js';

const CATALOGS = {
    ar,
    es,
    ja,
    ko,
    'pt-BR': ptBR,
    'pseudo-rtl': pseudoRtl,
    ru,
    'zh-CN': zhCN,
};

// These values name an upstream protocol identifier or a compatibility format,
// not the wallet product. Every exception is keyed so new copy cannot bypass review.
const XCHAIN_ALLOWLIST = Object.freeze({
    'coSigner.policy.tokens.fieldHelp': 'XCHAIN is an example protocol ticker.',
    'flows.protocolFee.amount': 'XCHAIN is the protocol fee ticker.',
    'flows.protocolFee.toggleHelp': 'XCHAIN is the protocol fee balance ticker.',
    'routes.stakeForm.fromHelp': 'XCHAIN is the protocol staking ticker.',
    'scan.error.unknownXchainIntent': 'Legacy XChain links must still be identified in errors.',
    'screen.CoSignerPolicyEditor.tokenPlaceholder': 'XCHAIN is an example protocol ticker on the hidden co-signer surface.',
    'screen.CoSignerPolicyEditor.xchainPlaceholder': 'XCHAIN is the protocol ticker on the hidden co-signer surface.',
    'screen.CreateBetFeedForm.marketCost': 'XCHAIN is the protocol fee ticker on the hidden bet-authoring surface.',
    'screen.CreatePollForm.creationDepositHelp': 'XCHAIN is the protocol ticker on the hidden poll-authoring surface.',
    'screen.CreatePollForm.depositInvalid': 'XCHAIN is the protocol ticker on the hidden poll-authoring surface.',
    'screen.CreatePollForm.escrowExceedsBalance': 'XCHAIN is the protocol ticker on the hidden poll-authoring surface.',
    'screen.CreatePollForm.escrowToFundCallHelp': 'XCHAIN is the protocol ticker on the hidden poll-authoring surface.',
    'screen.CreatePollForm.xchainAvailable': 'XCHAIN is the protocol ticker on the hidden poll-authoring surface.',
    'screen.DividendForm.protocolFeeBalance': 'XCHAIN is the upstream balance ticker in the disabled protocol-fee lane.',
    'screen.ExecuteContractForm.tickPlaceholder': 'XCHAIN is an example protocol ticker on the hidden contract surface.',
    'screen.NativeFeeToggle.paymentChoice': 'XCHAIN is the upstream balance ticker in the disabled protocol-fee toggle.',
    'screen.StakingForm.amountExceedsXchainAvailable': 'XCHAIN is the protocol ticker on the hidden staking surface.',
    'screen.StakingForm.fullXchainAmount': 'XCHAIN is the protocol ticker on the hidden staking surface.',
    'screen.StakingForm.networkActionHelp': 'XCHAIN is the protocol ticker on the hidden staking surface.',
    'screen.StakingForm.networkStakeSummary': 'XCHAIN is the protocol ticker on the hidden staking surface.',
    'screen.StakingForm.partialClaimSummary': 'XCHAIN is the protocol ticker on the hidden staking surface.',
    'screen.StakingForm.partialUnstakeSummary': 'XCHAIN is the protocol ticker on the hidden staking surface.',
    'screen.StakingForm.stakeModeHelp': 'XCHAIN is the protocol ticker on the hidden staking surface.',
    'screen.StakingForm.stakeXchain': 'XCHAIN is the protocol ticker on the hidden staking surface.',
    'screen.StakingForm.totalStakeBasis': 'XCHAIN is the protocol ticker on the hidden staking surface.',
    'screen.StakingForm.unstakeBroadcast': 'XCHAIN is the protocol ticker on the hidden staking surface.',
    'screen.StakingForm.validatorTargetHelp': 'XCHAIN is the protocol ticker on the hidden staking surface.',
    'screen.StakingForm.xchainAmount': 'XCHAIN is the protocol ticker on the hidden staking surface.',
    'screen.StakingForm.xchainAvailable': 'XCHAIN is the protocol ticker on the hidden staking surface.',
    'screen.StakingList.value0XCHAINReward': 'XCHAIN is the protocol reward ticker on the hidden staking surface.',
    'settings.testNetworks.faucet.mint': 'XCHAIN is the test protocol token ticker.',
    'settings.testNetworks.faucet.mintLabel': 'XCHAIN is the test protocol token ticker.',
    'settings.testNetworks.faucet.mintLine': 'XCHAIN is the test protocol token ticker.',
    'stakeNew.validatorDescription': 'XCHAIN is the protocol staking ticker.',
});

const XCHAIN_TEXT = /xchain|إكس تشين/iu;
const FORBIDDEN_VISIBLE_BRANDING = /xchain|litecoin|\bLTC\b/iu;
const BRANDING_COPY_KEYS = Object.freeze([
    'party.migration.defaultWalletName',
    'party.migration.encryptingWallet',
    'party.migration.whyUpgrade',
    'party.settings.backup.exportDescription',
    'party.settings.backup.exampleUrl',
]);
const UPSTREAM_BRANDING_COPY_KEYS = Object.freeze([
    'migration.defaultWalletName',
    'migration.encryptingWallet',
    'migration.whyUpgrade',
    'settings.backup.saveTheWalletAddressesLabels',
    'settings.backup.httpsExampleComMyBackup',
]);

afterEach(async () => {
    await setLocale('en');
});

describe('translated PartyWallet catalogs', () => {
    it.each(Object.entries(CATALOGS))(
        'brands the full %s catalog through registerLocale',
        (locale, catalog) => {
            registerLocale(locale, catalog);

            const remaining = Object.entries(DICTIONARIES[locale])
                .filter(([, value]) => typeof value === 'string' && XCHAIN_TEXT.test(value))
                .map(([key]) => key);

            expect(remaining.filter((key) => !Object.hasOwn(XCHAIN_ALLOWLIST, key))).toEqual([]);
            expect(DICTIONARIES[locale]['settings.about.logoAlt']).toContain('PartyWallet');
        },
    );

    it('defines every translated override against a real English message key', () => {
        for (const key of LOCALIZED_OVERRIDE_KEYS) {
            expect(Object.hasOwn(en, key), key).toBe(true);
        }
    });

    it.each(Object.entries(CATALOGS))(
        'serves localized fork-only shared messages in %s',
        (locale, catalog) => {
            registerLocale(locale, catalog);
            expect(Object.keys(PARTY_FORK_TRANSLATIONS[locale]).sort()).toEqual(
                Object.keys(PARTY_FORK_MESSAGES).sort(),
            );
            for (const key of Object.keys(PARTY_FORK_MESSAGES)) {
                expect(DICTIONARIES[locale][key], key)
                    .toBe(PARTY_FORK_TRANSLATIONS[locale][key]);
            }
        },
    );

    it.each([['en', en], ...Object.entries(CATALOGS)])(
        'keeps visible migration and backup branding out of %s',
        (locale, catalog) => {
            registerLocale(locale, catalog);
            for (const key of BRANDING_COPY_KEYS) {
                expect(DICTIONARIES[locale][key], key).toBeTypeOf('string');
                expect(DICTIONARIES[locale][key], key).not.toMatch(FORBIDDEN_VISIBLE_BRANDING);
            }
            for (const key of UPSTREAM_BRANDING_COPY_KEYS) {
                expect(DICTIONARIES[locale][key], key).not.toMatch(FORBIDDEN_VISIBLE_BRANDING);
            }
            expect(DICTIONARIES[locale]['party.settings.backup.exportDescription'])
                .toContain('.partywallet');
            expect(DICTIONARIES[locale]['party.settings.backup.exampleUrl'])
                .toContain('.partywallet');
        },
    );

    it('normalizes the localized Arabic product scheme', () => {
        registerLocale('ar', ar);
        expect(DICTIONARIES.ar['scan.pastePlaceholder']).toContain('partywallet:');
    });

    it.each(Object.entries(CATALOGS).filter(([locale]) => locale !== 'pseudo-rtl'))(
        'applies every natural-language override to %s',
        (locale, catalog) => {
            registerLocale(locale, catalog);
            for (const key of LOCALIZED_OVERRIDE_KEYS) {
                expect(Object.hasOwn(DICTIONARIES[locale], key), key).toBe(true);
                expect(DICTIONARIES[locale][key]).toBe(LOCALE_MESSAGE_OVERRIDES[locale][key]);
            }
        },
    );

    it('applies English semantic overrides inside pseudo-RTL markers', () => {
        registerLocale('pseudo-rtl', pseudoRtl);
        for (const key of LOCALIZED_OVERRIDE_KEYS) {
            const englishExpected = brandEnglishMessages({ [key]: en[key] })[key];
            const expected = PSEUDO_RTL_MESSAGE_OVERRIDES[key]
                || `\u200f⟦${englishExpected}⟧`;
            expect(DICTIONARIES['pseudo-rtl'][key]).toBe(expected);
        }
    });
});
