// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

'use strict';

const { PARTY_DESKTOP_FEED_URL } = require('../releaseFeed.cjs');
const {
    PARTY_ALWAYS_CLAIMED,
    PARTY_PAYMENT_SCHEMES,
} = require('../links/partySchemes.js');

/** Apply user-facing PartyWallet identity without renaming upstream internals. */
function applyPartyDesktopIdentity(config, { stagingFeedUrl = null } = {}) {
    config.appId = 'io.partywallet.app.desktop';
    config.productName = 'PartyWallet';
    config.protocols = [
        { name: 'PartyWallet Link', schemes: [PARTY_ALWAYS_CLAIMED[0]] },
        { name: 'Counterparty Link', schemes: [PARTY_ALWAYS_CLAIMED[1]] },
        { name: 'Dogeparty Link', schemes: [PARTY_ALWAYS_CLAIMED[2]] },
        { name: 'FreeWallet Link', schemes: [PARTY_ALWAYS_CLAIMED[3]] },
        { name: 'DogeWallet Link', schemes: [PARTY_ALWAYS_CLAIMED[4]] },
        { name: 'Bitcoin Payment', schemes: [PARTY_PAYMENT_SCHEMES[0]] },
        { name: 'Dogecoin Payment', schemes: [PARTY_PAYMENT_SCHEMES[1]] },
    ];

    config.mac.artifactName = 'partywallet-desktop-${version}-${arch}-mac.${ext}';
    config.dmg.artifactName = config.mac.artifactName;
    config.mas.artifactName = 'partywallet-desktop-${version}-${arch}-mas.${ext}';
    config.win.artifactName = 'partywallet-desktop-${version}-${arch}-win.${ext}';
    config.nsis.artifactName = 'partywallet-desktop-setup-${version}-${arch}.${ext}';
    config.appx.artifactName = 'partywallet-desktop-${version}-${arch}-appx.${ext}';
    if (config.appx.identityName === '61007DankestLLC.XChainWallet') {
        config.appx.identityName = '61007DankestLLC.PartyWallet';
    }
    config.appx.applicationId = 'PartyWallet';

    config.linux.executableName = 'partywallet-desktop';
    config.linux.maintainer = 'Dankest, LLC <support@partywallet.io>';
    config.linux.synopsis = 'Self-custodial PartyWallet desktop wallet';
    config.appImage.artifactName = 'partywallet-desktop-${version}-${arch}.${ext}';
    config.deb.artifactName = 'partywallet-desktop_${version}_${arch}.${ext}';
    config.snapcraft.artifactName = 'partywallet-desktop_${version}_${arch}.${ext}';
    config.snapcraft.name = 'partywallet';
    config.snapcraft.core24.summary = 'Self-custodial PartyWallet desktop wallet';

    config.publish[0].url = stagingFeedUrl || PARTY_DESKTOP_FEED_URL;
    return config;
}

module.exports = {
    PARTY_DESKTOP_FEED_URL,
    applyPartyDesktopIdentity,
};
