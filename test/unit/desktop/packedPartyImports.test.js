// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import partyReleaseFeed from '@partywallet/party/releaseFeed.cjs';
import { parseFreewalletCallback } from '@partywallet/party/links/freewalletCallback.js';
import { parseFreewalletLink } from '@partywallet/party/links/freewalletLinks.js';
import { PARTY_ALWAYS_CLAIMED } from '@partywallet/party/links/partySchemes.js';
import protocolSource from '../../../packages/desktop/main/protocol.js?raw';
import siteRequestSource from '../../../packages/desktop/main/siteRequest.js?raw';
import updaterSource from '../../../packages/desktop/main/updater.js?raw';

describe('packed desktop PartyWallet imports', () => {
    it('resolves every main-process PartyWallet subpath through the package', () => {
        expect(partyReleaseFeed.PARTY_RELEASE_FEED_BASE_URL).toBe('https://releases.partywallet.io/');
        expect(parseFreewalletCallback).toBeTypeOf('function');
        expect(parseFreewalletLink).toBeTypeOf('function');
        expect(PARTY_ALWAYS_CLAIMED).toContain('partywallet');
    });

    it('keeps desktop main-process imports inside the packed archive', () => {
        expect(protocolSource).toContain("from '@partywallet/party/links/partySchemes.js'");
        expect(protocolSource).toContain("from '@partywallet/party/links/freewalletLinks.js'");
        expect(siteRequestSource)
            .toContain("from '@partywallet/party/links/freewalletCallback.js'");
        expect(updaterSource).toContain("from '@partywallet/party/releaseFeed.cjs'");

        for (const source of [protocolSource, siteRequestSource, updaterSource]) {
            expect(source).not.toContain("from '../../party/");
        }
    });
});
