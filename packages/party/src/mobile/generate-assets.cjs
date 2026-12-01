// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

'use strict';

const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const sharp = require('sharp');
const { PARTY_MOBILE_ICON_SOURCE } = require('./identity.cjs');

const source = resolve(__dirname, PARTY_MOBILE_ICON_SOURCE);
const mobileRoot = resolve(__dirname, '../../../mobile');

const densitySizes = {
    hdpi: 72,
    mdpi: 48,
    xhdpi: 96,
    xxhdpi: 144,
    xxxhdpi: 192,
};

const foregroundSizes = {
    hdpi: 162,
    mdpi: 108,
    xhdpi: 216,
    xxhdpi: 324,
    xxxhdpi: 432,
};

const splashSizes = {
    'drawable-land-hdpi/splash.png': [800, 480],
    'drawable-land-mdpi/splash.png': [480, 320],
    'drawable-land-xhdpi/splash.png': [1280, 720],
    'drawable-land-xxhdpi/splash.png': [1600, 960],
    'drawable-land-xxxhdpi/splash.png': [1920, 1280],
    'drawable-port-hdpi/splash.png': [480, 800],
    'drawable-port-mdpi/splash.png': [320, 480],
    'drawable-port-xhdpi/splash.png': [720, 1280],
    'drawable-port-xxhdpi/splash.png': [960, 1600],
    'drawable-port-xxxhdpi/splash.png': [1280, 1920],
    'drawable/splash.png': [480, 320],
};

async function squareAsset(size, scale = 0.88, background = '#ffffff') {
    const markSize = Math.round(size * scale);
    const mark = await sharp(source).resize(markSize, markSize, { fit: 'contain' }).png().toBuffer();
    return sharp({
        create: { width: size, height: size, channels: 4, background },
    }).composite([{ input: mark, gravity: 'centre' }]).removeAlpha().png().toBuffer();
}

async function foregroundAsset(size) {
    const markSize = Math.round(size * 0.58);
    const mark = await sharp(source).resize(markSize, markSize, { fit: 'contain' }).png().toBuffer();
    return sharp({
        create: { width: size, height: size, channels: 4, background: '#00000000' },
    }).composite([{ input: mark, gravity: 'centre' }]).png().toBuffer();
}

async function appearanceAsset(size, appearance) {
    const markSize = Math.round(size * 0.88);
    let mark = sharp(source).resize(markSize, markSize, { fit: 'contain' }).ensureAlpha();
    if (appearance === 'dark') {
        mark = mark.linear([0, 0, 0, 1], [255, 255, 255, 0]);
    } else if (appearance === 'tinted') {
        mark = mark.grayscale();
    }
    const markBytes = await mark.png().toBuffer();
    const canvas = sharp({
        create: { width: size, height: size, channels: 4, background: '#00000000' },
    }).composite([{ input: markBytes, gravity: 'centre' }]);
    return appearance === 'tinted'
        ? canvas.toColourspace('b-w').png().toBuffer()
        : canvas.png().toBuffer();
}

async function splashAsset(width, height) {
    const markSize = Math.round(Math.min(width, height) * 0.38);
    const mark = await sharp(source).resize(markSize, markSize, { fit: 'contain' }).png().toBuffer();
    return sharp({
        create: { width, height, channels: 3, background: '#ffffff' },
    }).composite([{ input: mark, gravity: 'centre' }]).png().toBuffer();
}

async function featureGraphic() {
    const mark = await sharp(source).resize(390, 390, { fit: 'contain' }).png().toBuffer();
    const copy = Buffer.from(`
        <svg width="1024" height="500" xmlns="http://www.w3.org/2000/svg">
          <style>
            .title { fill: #5f311f; font: 700 64px -apple-system, BlinkMacSystemFont, sans-serif; }
            .body { fill: #395c4c; font: 400 29px -apple-system, BlinkMacSystemFont, sans-serif; }
          </style>
          <text x="470" y="210" class="title">PartyWallet</text>
          <text x="470" y="265" class="body">Counterparty and Dogeparty</text>
          <text x="470" y="310" class="body">in one self-custodial wallet</text>
        </svg>
    `);
    return sharp({
        create: { width: 1024, height: 500, channels: 3, background: '#f7efe7' },
    }).composite([
        { input: mark, left: 40, top: 55 },
        { input: copy, left: 0, top: 0 },
    ]).removeAlpha().png().toBuffer();
}

async function expectedAssets() {
    const assets = new Map();
    const androidRes = 'android/app/src/main/res';
    for (const [density, size] of Object.entries(densitySizes)) {
        const icon = await squareAsset(size);
        assets.set(`${androidRes}/mipmap-${density}/ic_launcher.png`, icon);
        assets.set(`${androidRes}/mipmap-${density}/ic_launcher_round.png`, icon);
        assets.set(`android/wear/src/main/res/mipmap-${density}/ic_launcher.png`, icon);
        assets.set(
            `${androidRes}/mipmap-${density}/ic_launcher_foreground.png`,
            await foregroundAsset(foregroundSizes[density]),
        );
    }
    for (const [name, [width, height]] of Object.entries(splashSizes)) {
        assets.set(`${androidRes}/${name}`, await splashAsset(width, height));
    }

    const iosIcon = await squareAsset(1024);
    assets.set('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', iosIcon);
    assets.set(
        'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-dark-1024.png',
        await appearanceAsset(1024, 'dark'),
    );
    assets.set(
        'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-tinted-1024.png',
        await appearanceAsset(1024, 'tinted'),
    );
    assets.set('ios/App/WatchApp/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png', iosIcon);
    const iosSplash = await splashAsset(2732, 2732);
    for (const suffix of ['', '-1', '-2']) {
        assets.set(`ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732${suffix}.png`, iosSplash);
    }
    assets.set('store-assets/play/icon-512.png', await squareAsset(512));
    assets.set('store-assets/play/feature-graphic-1024x500.png', await featureGraphic());
    return assets;
}

async function generateAssets() {
    for (const [relativePath, bytes] of await expectedAssets()) {
        writeFileSync(resolve(mobileRoot, relativePath), bytes);
    }
}

if (require.main === module) {
    generateAssets().catch((error) => {
        console.error(error);
        process.exitCode = 1;
    });
}

module.exports = { expectedAssets, mobileRoot, source };
