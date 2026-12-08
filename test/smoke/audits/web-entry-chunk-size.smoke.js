// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const viteConfig = readFileSync(resolve(repoRoot, 'packages/web/vite.config.js'), 'utf8');
const budgetSource = readFileSync(resolve(repoRoot, 'packages/web/bundleBudget.js'), 'utf8');
const distHtmlPath = resolve(repoRoot, 'packages/web/dist/index.html');

const jsLimitMatch = budgetSource.match(/WEB_INITIAL_JS_SIZE_LIMIT\s*=\s*([\d_]+)/);
assert.ok(jsLimitMatch, 'web build declares an initial JavaScript size limit');
assert.equal(
    Number(jsLimitMatch[1].replaceAll('_', '')),
    900_000,
    'web initial JavaScript ceiling remains 900,000 bytes',
);

const cssLimitMatch = budgetSource.match(/WEB_INITIAL_CSS_SIZE_LIMIT\s*=\s*([\d_]+)/);
assert.ok(cssLimitMatch, 'web build declares an initial CSS size limit');
assert.equal(
    Number(cssLimitMatch[1].replaceAll('_', '')),
    100_000,
    'web initial CSS ceiling remains 100,000 bytes',
);
assert.match(
    budgetSource,
    /output\.isEntry[\s\S]{0,100}?output\.name === entryName/,
    'initial bundle guard identifies the main index entry',
);
assert.match(
    budgetSource,
    /for \(const fileName of chunk\.imports\)/,
    'initial bundle guard follows static chunk imports',
);
assert.ok(
    viteConfig.includes('initialBundleSizePlugin,'),
    'web build enables the initial bundle size guard',
);
assert.match(
    viteConfig,
    /generateBundle:\s*\{\s*order:\s*['"]post['"]/,
    'web build measures the entry after Vite writes the preload map',
);
assert.match(
    viteConfig,
    /hostType === ['"]html['"][\s\S]{0,500}?endsWith\(['"]\.css['"]\)/,
    'web build preserves HTML dependencies and per-import CSS preloads',
);
assert.match(
    viteConfig,
    /manualChunks[\s\S]{0,200}?\/node_modules\/\.pnpm\/qrcode@/,
    'web build keeps the shared QR encoder in a route-loaded chunk',
);
assert.match(
    viteConfig,
    /moduleSideEffects[\s\S]{0,200}?\/node_modules\/\.pnpm\/qrcode@/,
    'unused UI barrel exports do not preload the QR encoder',
);

// Check the on-disk main module when a build exists (the build guard covers every build).
if (existsSync(distHtmlPath)) {
    const distHtml = readFileSync(distHtmlPath, 'utf8');
    const entryMatch = distHtml.match(/<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["'](\/assets\/index-[^"']+\.js)["']/i);
    assert.ok(entryMatch, 'built web HTML names its main module script');
    const entryBytes = readFileSync(resolve(repoRoot, 'packages/web/dist', entryMatch[1].slice(1))).byteLength;
    assert.ok(
        entryBytes < 900_000,
        `built main module is ${entryBytes} bytes, below the 900,000-byte release limit`,
    );
    console.log('web-entry-chunk-size smoke: 13 passed');
} else {
    console.log('web-entry-chunk-size smoke: 11 passed (no web build, on-disk entry check not run)');
}
