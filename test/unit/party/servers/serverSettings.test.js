// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import {
    customPartyServerFromOptions,
    partyServerSettings,
    partyServerSummary,
    validatePartyServerUrl,
} from '../../../../packages/party/src/sdk/serverSettings.js';

describe('PartyWallet protocol server settings', () => {
    it('maps every supported network to its protocol default', () => {
        expect(partyServerSettings('bitcoin-mainnet')).toMatchObject({
            protocol: 'counterparty',
            defaultUrl: 'https://cp20-api.tokenscan.io:4001',
        });
        expect(partyServerSettings('bitcoin-testnet')).toMatchObject({
            protocol: 'counterparty',
            defaultUrl: 'https://cp20-api.tokenscan.io:14001',
        });
        expect(partyServerSettings('dogecoin-mainnet')).toMatchObject({
            protocol: 'dogeparty',
            defaultUrl: 'https://public.tokenscan.io:4006',
        });
        expect(partyServerSettings('dogecoin-testnet')).toMatchObject({
            protocol: 'dogeparty',
            defaultUrl: 'https://public.tokenscan.io:14006',
        });
    });

    it('accepts HTTPS and loopback HTTP but rejects malformed or remote HTTP URLs', () => {
        expect(validatePartyServerUrl('https://party-api.example/v2')).toBe(true);
        expect(validatePartyServerUrl('http://localhost:4000')).toBe(true);
        expect(validatePartyServerUrl('http://127.0.0.1:4000')).toBe(true);
        expect(validatePartyServerUrl('not a URL')).toBe(false);
        expect(validatePartyServerUrl('http://party-api.example')).toBe(false);
        expect(() => customPartyServerFromOptions('bitcoin-mainnet', {
            explorerUrl: 'http://party-api.example',
        })).toThrow(/HTTPS/);
    });

    it('treats the registry URL as a cleared override', () => {
        expect(customPartyServerFromOptions('bitcoin-mainnet', {
            explorerUrl: 'https://explorer.xchain.io',
        })).toBeNull();
    });

    it('summarizes default servers and custom hosts', () => {
        expect(partyServerSummary()).toBe('Default server');
        expect(partyServerSummary({
            custom: true,
            explorerUrl: 'https://counterparty.example:8443/api',
        })).toBe('counterparty.example:8443');
    });
});
