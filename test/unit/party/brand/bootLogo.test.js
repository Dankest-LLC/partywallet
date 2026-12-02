// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const read = (path, encoding) => readFileSync(join(root, path), encoding);

describe('PartyWallet loading screens', () => {
    it('loads the PartyWallet wallet, never an XChain image, on the React loading screen', () => {
        const source = read('packages/core/src/shared/routes/Loading.jsx', 'utf8');
        expect(source).toContain("branding/images/partywallet-boot-logo-152.png?inline'");
        expect(source).not.toMatch(/images\/xchain-[^'"]*\.(png|svg)/);
    });

    it('shows the same wallet bytes in the same box before and after the bundle loads', () => {
        const html = read('packages/web/index.html', 'utf8');
        const inline = html.match(/class="xc-boot"[^>]*><img [^>]*src="data:image\/png;base64,([A-Za-z0-9+/=]+)"/);
        expect(inline).not.toBeNull();
        expect(Buffer.from(inline[1], 'base64').equals(
            read('packages/core/src/branding/images/partywallet-boot-logo-152.png'),
        )).toBe(true);
        expect(html).toContain('<img alt="" width="152" height="94"');
        expect(html).toContain('.xc-boot img { display: block; width: 152px; height: 94px; object-fit: contain;');
    });
});
