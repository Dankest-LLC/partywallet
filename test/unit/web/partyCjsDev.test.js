// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// @vitest-environment node

import { describe, expect, it } from 'vitest';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const WEB_ROOT = fileURLToPath(new URL('../../../packages/web', import.meta.url));

describe('dev server serves the fork CommonJS release feed as an ES module', () => {
    it('exposes a default export the core importers can read', async () => {
        const server = await createServer({
            root: WEB_ROOT,
            logLevel: 'silent',
            server: { middlewareMode: true, hmr: false, watch: null },
        });
        try {
            const out = await server.transformRequest('/@fs' + fileURLToPath(
                new URL('../../../packages/party/src/releaseFeed.cjs', import.meta.url)));
            expect(out?.code).toMatch(/export default/);
        } finally {
            await server.close();
        }
    });
});
