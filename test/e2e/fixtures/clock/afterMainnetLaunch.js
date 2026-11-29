// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

// Starts a page's clock after mainnet launch. The dev-mock suite runs on the
// mainnet chains, and before MAINNET_LAUNCH_EPOCH compose refuses every
// XChain action there before the confirm opens, so a spec whose subject is
// that confirm starts its page one day past launch. The clock keeps running
// in real time from there, so timers, debounces and TTLs behave as usual.

import { MAINNET_LAUNCH_EPOCH } from '../../../../packages/core/src/flows/mainnetPrelaunch.js';

const ONE_DAY_MS = 86_400_000;

/** First instant the pinned page clock reads: one day after mainnet launch. */
export const AFTER_MAINNET_LAUNCH_MS = MAINNET_LAUNCH_EPOCH * 1000 + ONE_DAY_MS;

/**
 * Installs the page clock at AFTER_MAINNET_LAUNCH_MS. Call it before the
 * spec's first navigation (createWallet navigates).
 *
 * @param {import('@playwright/test').Page} page
 */
export async function startAfterMainnetLaunch(page) {
    await page.clock.install({ time: AFTER_MAINNET_LAUNCH_MS });
}
