// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import manifest from '../../../../packages/extension/manifest.json';
import {
    EXTENSION_ICON_SIZES,
    EXTENSION_ICON_SOURCE,
    extensionIconPath,
} from '../../../../packages/extension/iconConfig.js';

describe('PartyWallet extension manifest', () => {
    it('uses the PartyWallet identity and icon set', () => {
        expect(manifest.name).toBe('PartyWallet');
        expect(manifest.action.default_title).toBe('PartyWallet');
        expect(manifest.homepage_url).toBe('https://partywallet.io');
        expect(manifest.protocol_handlers).toContainEqual(expect.objectContaining({
            protocol: 'web+xchain',
            name: 'PartyWallet',
        }));
        expect(manifest.browser_specific_settings.gecko.id).toBe('io.partywallet.app.extension');
        expect(EXTENSION_ICON_SOURCE).toBe('../core/src/branding/images/partywallet-mark-1024.png');
        expect(manifest.icons).toEqual(Object.fromEntries(
            EXTENSION_ICON_SIZES.map((size) => [String(size), extensionIconPath(size)]),
        ));
        expect(manifest.action.default_icon).toEqual(manifest.icons);
    });

    it('contains no XChain host permission or CSP source', () => {
        const networkPolicy = JSON.stringify({
            csp: manifest.content_security_policy,
            hostPermissions: manifest.host_permissions,
        }).toLowerCase();

        expect(manifest.host_permissions).toEqual([]);
        expect(networkPolicy).not.toContain('xchain.io');
    });
});
