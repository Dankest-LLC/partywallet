// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

'use strict';

const {
    PARTY_DESKTOP_FEED_URL,
    applyPartyDesktopIdentity,
} = require('../desktop/identity.cjs');

function readDesktopAppId() {
    const config = {
        appx: {},
        appImage: {},
        deb: {},
        dmg: {},
        linux: {},
        mac: {},
        mas: {},
        nsis: {},
        publish: [{}],
        snapcraft: { core24: {} },
        win: {},
    };
    return applyPartyDesktopIdentity(config).appId;
}

const PARTY_APP_ID = readDesktopAppId().replace(/\.desktop$/, '');
const PARTY_APP_NAME = 'PartyWallet';
const PARTY_RELEASES_ORIGIN = new URL(PARTY_DESKTOP_FEED_URL).origin;
const PARTY_WEB_HOST = 'partywallet.io';
const PARTY_WALLET_HOST = `wallet.${PARTY_WEB_HOST}`;
const PARTY_MOBILE_ICON_SOURCE = '../../../core/src/branding/images/partywallet-mark-1024.png';

module.exports = {
    PARTY_APP_ID,
    PARTY_APP_NAME,
    PARTY_MOBILE_ICON_SOURCE,
    PARTY_RELEASES_ORIGIN,
    PARTY_WALLET_HOST,
    PARTY_WEB_HOST,
};
