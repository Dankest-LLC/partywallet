// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md.

import { describe, expect, it, vi } from 'vitest';

import {
    CONTACTS_PLUGIN_NAME,
    contactPickerAvailable,
    pickPhoneContact,
} from '../../../packages/core/src/shared/contactsPicker.js';

function nativeEnv(pick) {
    return {
        Capacitor: {
            isNativePlatform: () => true,
            Plugins: { XChainContacts: { pick } },
        },
    };
}

describe('contacts picker', () => {
    it('uses the native plugin and normalizes its record', async () => {
        expect(CONTACTS_PLUGIN_NAME).toBe('XChainContacts');
        const pick = vi.fn().mockResolvedValue({ name: 'Ada', phones: [{ label: 'mobile', value: '+1 555 0100' }] });
        const env = nativeEnv(pick);

        expect(contactPickerAvailable(env)).toBe(true);
        await expect(pickPhoneContact(env)).resolves.toEqual({
            name: 'Ada',
            phones: [{ label: 'mobile', value: '+1 555 0100' }],
            emails: [],
            postalAddresses: [],
            urls: [],
            birthday: null,
            image: null,
        });
        expect(pick).toHaveBeenCalledOnce();
    });

    it('returns null when the native picker is cancelled', async () => {
        await expect(pickPhoneContact(nativeEnv(vi.fn().mockResolvedValue({ cancelled: true })))).resolves.toBeNull();
    });

    it.each([
        ['no contacts plugin', { Capacitor: { isNativePlatform: () => true, Plugins: {} } }],
        ['a web contacts picker only', { navigator: { contacts: { select: vi.fn() } } }],
    ])('is unavailable with %s', async (_name, env) => {
        expect(contactPickerAvailable(env)).toBe(false);
        await expect(pickPhoneContact(env)).resolves.toBeNull();
        if (env.navigator) expect(env.navigator.contacts.select).not.toHaveBeenCalled();
    });
});
