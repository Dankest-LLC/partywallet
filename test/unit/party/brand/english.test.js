// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';

import { brandEnglishMessages } from '../../../../packages/party/src/brand/english.js';

describe('brandEnglishMessages', () => {
    it('replaces product phrases without changing keys or the input catalog', () => {
        const messages = Object.freeze({
            header: 'XChain Wallet',
            body: 'A wallet for the XChain Platform.',
            untouched: 'Receive Bitcoin',
        });

        expect(brandEnglishMessages(messages)).toEqual({
            header: 'PartyWallet',
            body: 'A wallet for PartyWallet.',
            untouched: 'Receive Bitcoin',
        });
        expect(messages.header).toBe('XChain Wallet');
    });

    it('rebrands XChain Platform license copy with natural product grammar', () => {
        expect(brandEnglishMessages({
            storage: 'XChain Platform keeps your recovery phrase on this device.',
            downloads: 'Verify downloads from official XChain Platform sources.',
            software: 'Software and tokens shown in XChain Platform may be subject to local laws.',
            features: 'Some XChain Platform features connect to third-party software.',
        })).toEqual({
            storage: 'PartyWallet keeps your recovery phrase on this device.',
            downloads: 'Verify downloads from official PartyWallet sources.',
            software: 'Software and tokens shown in PartyWallet may be subject to local laws.',
            features: 'Some PartyWallet features connect to third-party software.',
        });
    });

    it('overrides reachable product copy that uses the short XChain name', () => {
        const branded = brandEnglishMessages({
            'settings.about.logoAlt': 'XChain',
            'extension.sign.loginTitle': 'Login with XChain',
            'onboarding.welcomeTagline': 'Multi-chain wallet for the XChain platform.',
        });

        expect(branded).toEqual({
            'settings.about.logoAlt': 'PartyWallet',
            'extension.sign.loginTitle': 'Login with PartyWallet',
            'onboarding.welcomeTagline': 'The open-source, non-custodial wallet for Counterparty and Dogeparty.',
        });
    });

    it('preserves non-string catalog metadata', () => {
        expect(brandEnglishMessages({ count: 2 })).toEqual({ count: 2 });
    });

    it('preserves the legacy XChain link format in compatibility errors', () => {
        expect(brandEnglishMessages({
            'scan.error.unknownXchainIntent': "This XChain link isn't supported.",
        })).toEqual({
            'scan.error.unknownXchainIntent': "This XChain link isn't supported.",
        });
    });

    it('brands legacy explorer and raw-action literals through the fork catalog', () => {
        expect(brandEnglishMessages({
            explorer: 'View on the XChain explorer',
            advanced: 'Pick any XChain action to compose it from its raw fields.',
        })).toEqual({
            explorer: 'View on the PartyWallet explorer',
            advanced: 'Pick any available protocol action to compose it from its raw fields.',
        });
    });

    it('uses natural grammar when a branded action label follows an article', () => {
        expect(brandEnglishMessages({ summary: 'Carries an {label}' })).toEqual({
            summary: 'Carries a {label}',
        });
    });
});
