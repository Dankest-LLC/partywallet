// @vitest-environment node
// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';
import { STALENESS_MS, verdictRank } from '../../../../packages/core/src/shared/hooks/useConfirmAction.js';
import { requireSdkDeep, sdkInstalled } from '../../../helpers/sdkDeepPaths.js';

describe('useConfirmAction preflight lifecycle parity with the SDK', () => {
    if (!sdkInstalled()) {
        it('lifecycle parity guard requires the xchain-sdk package', (ctx) => {
            if (process.env.XCHAIN_REQUIRE_SIBLINGS === '1') {
                throw new Error(
                    'xchain-sdk could not be resolved; this guard pins useConfirmAction '
                    + 'staleness and verdict degradation against the SDK.'
                );
            }
            ctx.skip();
        });
        return;
    }

    const { STALENESS_MS: sdkStalenessMs } = requireSdkDeep('preflightConstants');
    const { degraded } = requireSdkDeep('preflightLifecycle');
    const verdicts = ['pass', 'warn', 'fail'];

    it('uses the SDK staleness window', () => {
        expect(STALENESS_MS).toBe(sdkStalenessMs);
    });

    it('orders every verdict pair like the SDK degraded helper', () => {
        for (const oldVerdict of verdicts) {
            for (const newVerdict of verdicts) {
                expect(
                    verdictRank(newVerdict) > verdictRank(oldVerdict),
                    `${oldVerdict} -> ${newVerdict}`
                ).toBe(degraded(oldVerdict, newVerdict));
            }
        }
    });
});
