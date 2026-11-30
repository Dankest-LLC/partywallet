// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it, vi } from 'vitest';
import {
    hasNativeContactPicker,
    NATIVE_CONTACT_PICKER_FIELDS,
    pickNativeContact,
    pickNativeContacts,
    WEB_CONTACT_PICKER_PROPERTIES,
} from '../../../packages/core/src/schemas/contact.js';

describe('native contact picker injection', () => {
    it('uses an injected shell plugin without importing the shell from the schema', async () => {
        const pickContacts = vi.fn().mockResolvedValue({
            contacts: [{ id: 'native-1', displayName: 'Ada Lovelace' }],
        });
        const nativePlugin = { pickContacts };

        expect(hasNativeContactPicker({}, nativePlugin)).toBe(true);
        await expect(pickNativeContacts({
            env: {},
            nativePlugin,
            now: '2026-11-29T12:00:00.000Z',
        })).resolves.toMatchObject([{ id: 'native-1', name: 'Ada Lovelace' }]);
        expect(pickContacts).toHaveBeenCalledWith({
            fields: [...NATIVE_CONTACT_PICKER_FIELDS],
            multiple: true,
        });
    });

    it('keeps the browser Contact Picker fallback', async () => {
        const select = vi.fn().mockResolvedValue([{ name: ['Grace Hopper'] }]);
        const getProperties = vi.fn().mockResolvedValue(['name', 'email']);
        const env = { navigator: { contacts: { getProperties, select } } };

        expect(hasNativeContactPicker(env)).toBe(true);
        await expect(pickNativeContact({
            env,
            now: '2026-11-29T12:00:00.000Z',
        })).resolves.toMatchObject({ name: 'Grace Hopper' });
        expect(select).toHaveBeenCalledWith(
            WEB_CONTACT_PICKER_PROPERTIES.filter((property) => ['name', 'email'].includes(property)),
            { multiple: false },
        );
    });
});
