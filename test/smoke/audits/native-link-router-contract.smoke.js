// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
    claimedDeepLinkRoute,
    deepLinkRoute,
    INVALID_DEEP_LINK_MESSAGE,
} from '../../../packages/desktop/renderer/deepLinkRoute.js';
import {
    APP_SCHEMES,
    isAcceptableDeepLink,
} from '../../../packages/web/src/deeplinks/nativeDeepLinks.js';
// PartyWallet fork seam: Derive both verified web-link claims from the fork contract.
import {
    PARTY_WALLET_LINK_ORIGIN,
    PARTY_WALLET_LINK_PATH,
    PARTY_WEB_LINK_ORIGIN,
    PARTY_WEB_LINK_PATH,
} from '../../../packages/party/src/links/partySchemes.js';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const read = (...parts) => readFileSync(join(root, ...parts), 'utf8');

const bip21 = read('packages/core/src/uri/bip21.js');
const manifest = read('packages/mobile/android/app/src/main/AndroidManifest.xml');
const androidInbox = read(
    'packages/mobile/android/app/src/main/java/io/xchain/wallet/android/links/XChainLinksPlugin.java',
);
const androidIntakeRule = read(
    'packages/mobile/android/app/src/main/java/io/xchain/wallet/android/links/LinkIntakeRule.java',
);
const infoPlist = read('packages/mobile/ios/App/App/Info.plist');
const entitlements = read('packages/mobile/ios/App/App/App.entitlements');
const iosInbox = read('packages/mobile/ios/App/App/links/XChainLinksPlugin.swift');
const webApp = read('packages/web/src/App.jsx');

const origin = PARTY_WEB_LINK_ORIGIN;
const walletOrigin = PARTY_WALLET_LINK_ORIGIN;
const prefix = PARTY_WEB_LINK_PATH;
const walletPrefix = PARTY_WALLET_LINK_PATH;
const webHost = new URL(origin).host;
const walletHost = new URL(walletOrigin).host;

const verifiedFilters = [...manifest.matchAll(/<intent-filter android:autoVerify="true">([\s\S]*?)<\/intent-filter>/g)];
assert.equal(verifiedFilters.length, 2, 'Android must have two auto-verified App Link filters');
const appLinks = verifiedFilters.map((filter) => {
    const match = /<data android:scheme="https" android:host="([^"]+)" android:pathPrefix="([^"]+)" \/>/
        .exec(filter[1]);
    assert.ok(match, 'each verified Android filter must constrain scheme, host, and path');
    return { host: match[1], prefix: match[2] };
});
assert.deepEqual(
    appLinks,
    [
        { host: webHost, prefix },
        { host: walletHost, prefix: walletPrefix },
    ],
    'the verified Android claims must equal the web-link patterns accepted by the router',
);

const uriMaxLength = /URI_MAX_LENGTH\s*=\s*([\d_]+)/.exec(bip21)?.[1];
const androidMaxLength = /private static final int MAX_LINK_LENGTH\s*=\s*([\d_]+);/
    .exec(androidInbox)?.[1];
assert.ok(uriMaxLength && androidMaxLength, 'the core and Android intake must declare link-length caps');
assert.equal(
    Number(androidMaxLength.replaceAll('_', '')),
    Number(uriMaxLength.replaceAll('_', '')),
    'the Android link-length cap must equal the core URI cap',
);
// PartyWallet fork seam: the Android plugin delegates host checks to the shared intake rule.
assert.ok(
    androidInbox.includes('LinkIntakeRule.accepts(') && androidIntakeRule.includes('HOST_WALLET.equalsIgnoreCase(host)'),
    'the Android intake must check the wallet host through the shared intake rule',
);

const entitlementHosts = [...entitlements.matchAll(/<string>applinks:([^<]+)<\/string>/g)].map((m) => m[1]);
assert.deepEqual(
    entitlementHosts,
    [webHost, walletHost],
    'iOS must associate both router-owned web hosts in router order',
);

const schemeArray = /<key>CFBundleURLSchemes<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(infoPlist)?.[1];
assert.ok(schemeArray, 'iOS must declare its inbound custom schemes');
const iosSchemes = [...schemeArray.matchAll(/<string>([^<]+)<\/string>/g)].map((m) => `${m[1]}:`).sort();
// PartyWallet fork seam: Pin both native shells and the shared JavaScript list to the exact scheme set.
const jsSchemes = [...APP_SCHEMES].sort();
const expectedNativeSchemes = [
    'bitcoin:', 'counterparty:', 'dogecoin:', 'dogeparty:', 'dogewallet:',
    'freewallet:', 'partywallet:',
];
assert.deepEqual(iosSchemes, expectedNativeSchemes, 'iOS must claim exactly the PartyWallet schemes');
assert.deepEqual(jsSchemes, expectedNativeSchemes, 'the web intake must accept every native PartyWallet scheme');

const intentFilterBodies = [...manifest.matchAll(/<intent-filter(?:\s[^>]*)?>([\s\S]*?)<\/intent-filter>/g)]
    .map((match) => match[1]);
const androidSchemes = intentFilterBodies.flatMap((body) => [...body.matchAll(/<data android:scheme="([^"]+)" \/>/g)])
    .map((m) => `${m[1]}:`).sort();
assert.deepEqual(androidSchemes, expectedNativeSchemes, 'Android must claim exactly the PartyWallet schemes');
const androidQueries = /<queries>([\s\S]*?)<\/queries>/.exec(manifest)?.[1];
assert.match(
    androidQueries ?? '',
    /<intent>\s*<action android:name="android\.intent\.action\.VIEW" \/>\s*<category android:name="android\.intent\.category\.BROWSABLE" \/>\s*<data android:scheme="https" \/>\s*<\/intent>/,
    'Android must query the https VIEW BROWSABLE handler outside every intent filter',
);
assert.ok(intentFilterBodies.every((body) => !body.includes('<queries>')), 'Android queries must be outside every intent filter');

for (const [source, pathConstant, pathCheck, label] of [
    [androidIntakeRule, /PATH_PREFIX_WEB\s*=\s*"([^"]+)"/, 'encodedPath.startsWith(PATH_PREFIX_WEB)', 'Android'],
    [iosInbox, /pathPrefixWeb\s*=\s*"([^"]+)"/, 'percentEncodedPath.hasPrefix(Self.pathPrefixWeb)', 'iOS'],
]) {
    assert.equal(pathConstant.exec(source)?.[1], prefix, `${label} native intake path must equal the router path`);
    assert.ok(source.includes(pathCheck), `${label} native intake must enforce its declared path`);
}

const registry = { chainIdFor: () => 'bitcoin-mainnet' };
const valid = `${origin}${prefix}?uri=${encodeURIComponent('partywallet:BTC/receive')}`;
const deep = `${origin}${prefix}v1/invoice/9?uri=${encodeURIComponent('partywallet:BTC/receive')}`;
for (const url of [valid, deep]) {
    assert.equal(isAcceptableDeepLink(url), true, `${url} must pass the mobile intake`);
    assert.equal(deepLinkRoute(url, registry)?.view, 'receive', `${url} must reach the requested safe form`);
}
for (const path of ['/wallet/link', '/wallet/linkage/x', '/wallet/privacy/', '/wallet/support/']) {
    const url = `${origin}${path}?uri=${encodeURIComponent('partywallet:BTC/send')}`;
    assert.equal(isAcceptableDeepLink(url), false, `${url} must remain outside the native claim`);
    assert.equal(deepLinkRoute(url, registry), null, `${url} must not select a wallet route`);
}
assert.match(
    webApp,
    /const nav = useNavHistory\(\{\s*initialView: \/\*\* @type \{[^}]*\} \*\/ \('home'\),/,
    'an unclaimed path that starts the shell must leave the wallet on its safe Home default',
);
assert.match(
    webApp,
    /const route = claimedDeepLinkRoute\(raw, APP_CHAIN_REGISTRY\);[\s\S]*?route\.view === 'deep-link-error'[\s\S]*?setDeepLinkNotice\(route\.message\);[\s\S]*?return;/,
    'an unknown claimed path must show an error without selecting an unrecognized view',
);
assert.deepEqual(
    claimedDeepLinkRoute('not-a-wallet-link', registry),
    { view: 'deep-link-error', message: INVALID_DEEP_LINK_MESSAGE },
    'a malformed claimed payload must become the fixed plain error',
);

console.log('native link router contract smoke OK');
