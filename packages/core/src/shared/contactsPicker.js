// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { getNativePlugin } from './nativeShell.js';

export const CONTACTS_PLUGIN_NAME = 'XChainContacts';

export function contactPickerAvailable(env = globalThis) {
    return getNativePlugin(CONTACTS_PLUGIN_NAME, { env, method: 'pick' }) !== null;
}

export async function pickPhoneContact(env = globalThis) {
    const plugin = getNativePlugin(CONTACTS_PLUGIN_NAME, { env, method: 'pick' });
    if (!plugin) return null;
    const picked = await plugin.pick();
    if (!picked || picked.cancelled === true) return null;
    return {
        name: typeof picked.name === 'string' ? picked.name : '',
        phones: Array.isArray(picked.phones) ? picked.phones : [],
        emails: Array.isArray(picked.emails) ? picked.emails : [],
        postalAddresses: Array.isArray(picked.postalAddresses) ? picked.postalAddresses : [],
        urls: Array.isArray(picked.urls) ? picked.urls : [],
        birthday: picked.birthday ?? null,
        image: picked.image ?? null,
    };
}
