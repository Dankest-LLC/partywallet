// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..', '..');
const mobile = join(root, 'packages', 'mobile');
const require = createRequire(import.meta.url);
const identity = require(join(root, 'packages', 'party', 'src', 'mobile', 'identity.cjs'));
const assets = require(join(root, 'packages', 'party', 'src', 'mobile', 'generate-assets.cjs'));

const text = (path) => readFileSync(join(mobile, path), 'utf8');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

describe('PartyWallet mobile identity', () => {
    it('uses the desktop app family for Capacitor, Android, and iOS', () => {
        const capacitor = JSON.parse(text('capacitor.config.json'));
        const android = text('android/app/build.gradle');
        const wear = text('android/wear/build.gradle');
        const xcode = text('ios/App/App.xcodeproj/project.pbxproj');

        expect(identity.PARTY_APP_ID).toBe('io.partywallet.app');
        expect(capacitor).toMatchObject({ appId: identity.PARTY_APP_ID, appName: 'PartyWallet' });
        expect(android).toContain('applicationId "io.partywallet.app"');
        expect(wear).toContain("applicationId 'io.partywallet.app'");
        expect(xcode).toContain('PRODUCT_BUNDLE_IDENTIFIER = io.partywallet.app;');
        expect(xcode).toContain('DEVELOPMENT_TEAM = 829JG9YLH3;');
        expect(xcode).not.toContain('PRODUCT_BUNDLE_IDENTIFIER = io.xchain.wallet.ios');
    });

    it('brands native phone and watch surfaces', () => {
        const surfaces = [
            'android/app/src/main/res/values/strings.xml',
            'android/wear/src/main/res/values/strings.xml',
            'android/wear/src/main/res/values/wear.xml',
            'ios/App/App/Info.plist',
            'ios/App/App/Base.lproj/LaunchScreen.storyboard',
            'ios/App/App/SceneDelegate.swift',
            'ios/App/WatchApp/en.lproj/Localizable.strings',
            'ios/App/WatchWidgets/en.lproj/Localizable.strings',
        ].map(text).join('\n');

        expect(surfaces).toContain('PartyWallet');
        expect(surfaces).not.toContain('XChain Wallet');
    });

    it('accepts links only from PartyWallet hosts and supported coin schemes', () => {
        const manifest = text('android/app/src/main/AndroidManifest.xml');
        const androidIntake = text('android/app/src/main/java/io/xchain/wallet/android/links/LinkIntakeRule.java');
        const androidPlugin = text('android/app/src/main/java/io/xchain/wallet/android/links/XChainLinksPlugin.java');
        const entitlements = text('ios/App/App/App.entitlements');
        const iosIntake = text('ios/App/App/links/XChainLinksPlugin.swift');
        const linkSurfaces = [manifest, androidIntake, androidPlugin, entitlements, iosIntake].join('\n');

        expect(linkSurfaces).toContain('partywallet.io');
        expect(linkSurfaces).toContain('wallet.partywallet.io');
        expect(linkSurfaces).not.toContain('xchain.io');
        expect(linkSurfaces).not.toContain('litecoin');
    });

    it('publishes Android association metadata for the PartyWallet app', () => {
        const association = JSON.parse(text('assetlinks.template.json'));
        expect(association[0].target.package_name).toBe(identity.PARTY_APP_ID);
        expect(JSON.stringify(association)).toContain('partywallet.io');
        expect(JSON.stringify(association)).not.toContain('xchain.io');
    });

    it('keeps update feeds on the PartyWallet release host', () => {
        const latest = JSON.parse(text('latest.json.template'));
        const releases = JSON.parse(text('releases.json.template'));
        const androidVault = text('android/app/src/main/java/io/xchain/wallet/android/vault/XChainVaultPlugin.java');

        expect(identity.PARTY_RELEASES_ORIGIN).toBe('https://releases.partywallet.io');
        expect(latest['//']).toContain(`${identity.PARTY_RELEASES_ORIGIN}/android/latest.json`);
        expect(releases.channels['android-direct'].url).toMatch(/^https:\/\/releases\.partywallet\.io\//);
        expect(releases.channels['android-play'].url).toContain(`id=${identity.PARTY_APP_ID}`);
        expect(androidVault).toContain(`${identity.PARTY_RELEASES_ORIGIN}/android/latest.json`);
    });

    it('matches every generated icon and splash to the PartyWallet source recipe', async () => {
        const expected = await assets.expectedAssets();
        expect(assets.source).toBe(join(
            root,
            'packages',
            'core',
            'src',
            'branding',
            'images',
            'partywallet-mark-1024.png',
        ));
        expect(expected.size).toBeGreaterThan(35);
        for (const [relativePath, bytes] of expected) {
            expect(hash(readFileSync(join(assets.mobileRoot, relativePath))), relativePath).toBe(hash(bytes));
        }
    });

    it('wraps the PartyWallet web build with its SDK, visibility, and watch flow', () => {
        const build = text('scripts/build.js');
        const mobilePackage = JSON.parse(text('package.json'));
        const sdkFactory = text('../web/src/sdkFactory.js');
        const navigation = text('../core/src/ui/navHistory.js');
        const app = text('../web/src/App.jsx');

        expect(mobilePackage.dependencies['@xchain-wallet/web']).toBe('workspace:*');
        expect(build).toContain("const webDist = join(pkgRoot, '..', 'web', 'dist');");
        expect(build).toContain('cpSync(webDist, www, { recursive: true });');
        expect(sdkFactory).toContain('createPartySdkFactory');
        expect(navigation).toContain('partyViewOrHome');
        expect(app).toContain("party/src/watch/WatchAddressForm.jsx");
    });
});
