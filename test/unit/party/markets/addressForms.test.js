// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';

import {
    protocolToWalletAddress,
    walletToProtocolAddress,
} from '../../../../packages/party/src/sdk/addressForms.js';

const CORE_REGTEST = 'mjhmwsnGRjnu3kyantFW4gzJbRWwYQAug4';
const DOGEPARTY_ALIAS = 'nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi';
const DOGE_MAINNET = 'DDonateSk9p1NNwH4dur1Kev3YvSv349hQ';

describe('Dogeparty address forms', () => {
    it('converts regtest addresses in both directions', () => {
        const config = { protocol: 'dogeparty', networkKind: 'regtest' };

        expect(walletToProtocolAddress(CORE_REGTEST, config)).toBe(DOGEPARTY_ALIAS);
        expect(protocolToWalletAddress(DOGEPARTY_ALIAS, config)).toBe(CORE_REGTEST);
    });

    it('keeps mainnet and real testnet addresses unchanged', () => {
        expect(walletToProtocolAddress(DOGE_MAINNET, {
            protocol: 'dogeparty', networkKind: 'mainnet',
        })).toBe(DOGE_MAINNET);
        expect(protocolToWalletAddress(DOGE_MAINNET, {
            protocol: 'dogeparty', networkKind: 'mainnet',
        })).toBe(DOGE_MAINNET);
        expect(walletToProtocolAddress(DOGEPARTY_ALIAS, {
            protocol: 'dogeparty', networkKind: 'testnet',
        })).toBe(DOGEPARTY_ALIAS);
        expect(protocolToWalletAddress(DOGEPARTY_ALIAS, {
            protocol: 'dogeparty', networkKind: 'testnet',
        })).toBe(DOGEPARTY_ALIAS);
    });

    it('does not rewrite invalid or non-Dogeparty values', () => {
        const config = { protocol: 'dogeparty', networkKind: 'regtest' };

        expect(walletToProtocolAddress(`${CORE_REGTEST.slice(0, -1)}x`, config))
            .toBe(`${CORE_REGTEST.slice(0, -1)}x`);
        expect(walletToProtocolAddress(CORE_REGTEST, {
            protocol: 'counterparty', networkKind: 'regtest',
        })).toBe(CORE_REGTEST);
    });
});
