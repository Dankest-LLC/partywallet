// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import popupSource from '../../../../packages/extension/src/popup/App.jsx?raw';
import messagingSource from '../../../../packages/extension/src/popup/messaging.js?raw';

describe('PartyWallet extension watch-address wiring', () => {
    it('opens the form from Addresses and reaches the background host', () => {
        expect(popupSource).toContain("unlockedView === 'watch-address'");
        expect(popupSource).toContain("onWatchAddress={() => setUnlockedView('watch-address')}");
        expect(popupSource).toContain('messaging.addWatchAddressRequest');
        expect(popupSource).toContain('messaging.setActiveAddress');
        expect(messagingSource).toContain("sendMessage('wallet.addWatchAddress', opts)");
    });
});
