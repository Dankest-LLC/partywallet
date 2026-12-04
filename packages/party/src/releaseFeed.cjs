// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

'use strict';

const PARTY_RELEASE_FEED_BASE_URL = 'https://releases.partywallet.io/';
const PARTY_RELEASES_HOST = new URL(PARTY_RELEASE_FEED_BASE_URL).hostname;
const PARTY_DESKTOP_FEED_URL = new URL('desktop/', PARTY_RELEASE_FEED_BASE_URL).href;
const PARTY_ANDROID_FEED_URL = new URL('android/latest.json', PARTY_RELEASE_FEED_BASE_URL).href;
const PARTY_RELEASES_FEED_URL = new URL('releases.json', PARTY_RELEASE_FEED_BASE_URL).href;

module.exports = {
    PARTY_ANDROID_FEED_URL,
    PARTY_DESKTOP_FEED_URL,
    PARTY_RELEASE_FEED_BASE_URL,
    PARTY_RELEASES_FEED_URL,
    PARTY_RELEASES_HOST,
};
