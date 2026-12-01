// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import appSource from '../../../../packages/desktop/renderer/App.jsx?raw';
import messagingSource from '../../../../packages/desktop/renderer/messaging.js?raw';

describe('PartyWallet desktop watch-address wiring', () => {
    it('exposes the host message and renders the form from Addresses', () => {
        expect(messagingSource).toContain('export function addWatchAddressRequest(opts)');
        expect(messagingSource).toContain("sendMessage('wallet.addWatchAddress', opts)");
        expect(appSource).toContain("from '../../party/src/watch/WatchAddressForm.jsx'");
        expect(appSource).toContain("unlockedView === 'watch-address'");
        expect(appSource).toContain('messaging.addWatchAddressRequest({');
        expect(appSource).toContain("onWatchAddress={() => setUnlockedView('watch-address')}");
        expect(appSource).toContain('await messaging.setActiveAddress(');
    });
});
