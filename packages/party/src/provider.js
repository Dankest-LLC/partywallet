// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Name PartyWallet's injected provider apart from XChain Wallet's `window.xchain`.
// (Both extensions inject on every page; shared names made the web app adopt XChain Wallet.)
// The extension's inject and content scripts are plain scripts that cannot import this,
// so they repeat these literals; test/unit/party/provider.test.js keeps all three in step.
export const PARTY_PROVIDER = Object.freeze({
    global: 'partywallet',
    brand: 'isPartyWallet',
    readyEvent: 'partywallet#initialized',
    source: 'partywallet-inject',
    responseSource: 'partywallet-inject-response',
    eventSource: 'partywallet-inject-event',
});
