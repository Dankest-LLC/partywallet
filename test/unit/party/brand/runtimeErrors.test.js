// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';

import { MainnetPrelaunchError } from '../../../../packages/core/src/flows/mainnetPrelaunch.js';
import { PubkeyNotFoundError } from '../../../../packages/core/src/flows/messageAction.js';
import { assertMultiSendSupported } from '../../../../packages/core/src/flows/sendLegs.js';
import { ExtensionUnavailableError } from '../../../../packages/web/src/extensionWallet.js';

const FORBIDDEN_VISIBLE_BRANDING = /xchain|litecoin|\bLTC\b/iu;

function multiSendError() {
    try {
        assertMultiSendSupported({
            legs: [{ tick: 'BTC' }, { tick: 'BTC' }],
            descriptor: { coin: 'bitcoin' },
        });
    } catch (error) {
        return error;
    }
    return null;
}

describe('PartyWallet runtime error branding', () => {
    it('keeps reachable error copy free of upstream product and chain branding', () => {
        const errors = [
            new MainnetPrelaunchError('bitcoin-mainnet'),
            new PubkeyNotFoundError('bc1qrecipient'),
            multiSendError(),
            new ExtensionUnavailableError('connect'),
        ];

        for (const error of errors) {
            expect(error).toBeInstanceOf(Error);
            expect(error.message).not.toMatch(FORBIDDEN_VISIBLE_BRANDING);
        }
        expect(errors.at(-1).message).toContain('PartyWallet extension provider');
    });
});
