// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
    DESKTOP_ABOUT_PANEL_OPTIONS,
    DESKTOP_PRODUCT_NAME,
    DESKTOP_WINDOW_TITLE,
} from '../../../../packages/desktop/main/desktopPresentation.js';
import { WINDOWS_APP_USER_MODEL_ID } from '../../../../packages/desktop/main/appUserModelId.js';
import rendererHtml from '../../../../packages/desktop/renderer/index.html?raw';
import updaterSource from '../../../../packages/desktop/main/updater.js?raw';
import partyReleaseFeed from '../../../../packages/party/src/releaseFeed.cjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..', '..');
const desktop = join(root, 'packages', 'desktop');
const config = createRequire(import.meta.url)(join(desktop, 'electron-builder.config.cjs'));
const desktopPackage = JSON.parse(readFileSync(join(desktop, 'package.json'), 'utf8'));

function sha256(path) {
    return createHash('sha256').update(readFileSync(path)).digest('hex');
}

describe('PartyWallet desktop identity', () => {
    it('brands package, installer, native, and renderer surfaces', () => {
        expect(desktopPackage.name).toBe('@xchain-wallet/desktop');
        expect(desktopPackage).toMatchObject({
            homepage: 'https://partywallet.io',
            description: 'Self-custodial wallet for Counterparty and Dogeparty.',
            desktopName: 'partywallet-desktop.desktop',
        });
        expect(config).toMatchObject({
            appId: 'io.partywallet.app.desktop',
            productName: 'PartyWallet',
            linux: { executableName: 'partywallet-desktop' },
            appx: { applicationId: 'PartyWallet' },
        });
        expect(WINDOWS_APP_USER_MODEL_ID).toBe(config.appId);
        expect(DESKTOP_PRODUCT_NAME).toBe('PartyWallet');
        expect(DESKTOP_WINDOW_TITLE).toBe('PartyWallet');
        expect(DESKTOP_ABOUT_PANEL_OPTIONS.applicationName).toBe('PartyWallet');
        expect(rendererHtml).toContain('<title>PartyWallet</title>');
    });

    it('uses PartyWallet artifacts and release hosts', () => {
        expect(config.mac.artifactName).toMatch(/^partywallet-desktop-/);
        expect(config.dmg.artifactName).toBe(config.mac.artifactName);
        expect(config.mas.artifactName).toMatch(/^partywallet-desktop-/);
        expect(config.win.artifactName).toMatch(/^partywallet-desktop-/);
        expect(config.nsis.artifactName).toMatch(/^partywallet-desktop-/);
        expect(config.appx.artifactName).toMatch(/^partywallet-desktop-/);
        expect(config.appImage.artifactName).toMatch(/^partywallet-desktop-/);
        expect(config.deb.artifactName).toMatch(/^partywallet-desktop_/);
        expect(config.snapcraft.artifactName).toMatch(/^partywallet-desktop_/);
        expect(config.snapcraft.name).toBe('partywallet');
        expect(config.publish[0].url).toBe('https://releases.partywallet.io/desktop/');
        expect(partyReleaseFeed.PARTY_RELEASE_FEED_BASE_URL).toBe('https://releases.partywallet.io/');
        expect(partyReleaseFeed.PARTY_RELEASES_HOST).toBe('releases.partywallet.io');
        expect(partyReleaseFeed.PARTY_DESKTOP_FEED_URL).toBe('https://releases.partywallet.io/desktop/');
        expect(partyReleaseFeed.PARTY_ANDROID_FEED_URL)
            .toBe('https://releases.partywallet.io/android/latest.json');
        expect(partyReleaseFeed.PARTY_RELEASES_FEED_URL)
            .toBe('https://releases.partywallet.io/releases.json');
        expect(updaterSource).toContain('partyReleaseFeed.PARTY_RELEASE_FEED_BASE_URL');
    });

    it('advertises exactly the seven PartyWallet URI schemes', () => {
        expect(config.protocols).toEqual([
            { name: 'PartyWallet Link', schemes: ['partywallet'] },
            { name: 'Counterparty Link', schemes: ['counterparty'] },
            { name: 'Dogeparty Link', schemes: ['dogeparty'] },
            { name: 'FreeWallet Link', schemes: ['freewallet'] },
            { name: 'DogeWallet Link', schemes: ['dogewallet'] },
            { name: 'Bitcoin Payment', schemes: ['bitcoin'] },
            { name: 'Dogecoin Payment', schemes: ['dogecoin'] },
        ]);
    });

    it('builds every desktop icon from the PartyWallet mark', () => {
        const source = join(root, 'packages', 'core', 'src', 'branding', 'images', 'partywallet-mark-1024.png');
        const master = join(desktop, 'build', 'icon.png');
        expect(sha256(master)).toBe(sha256(source));
        for (const name of ['icon.icns', 'icon.ico']) {
            expect(readFileSync(join(desktop, 'build', name)).byteLength).toBeGreaterThan(1000);
        }
    });
});
