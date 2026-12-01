// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md.

import { CONTACT_PROFILE_KEYS } from '../../../schemas/contactProfile.js';

function isNonEmptyProfileValue(value) {
    return (Array.isArray(value) || typeof value === 'string') && value.length > 0;
}

export function withFormProfile(record, profile) {
    const result = { ...record };
    for (const key of CONTACT_PROFILE_KEYS) delete result[key];
    for (const key of CONTACT_PROFILE_KEYS) {
        if (isNonEmptyProfileValue(profile?.[key])) result[key] = profile[key];
    }
    return result;
}

export function contactHasDetail(entries, profile) {
    if (Array.isArray(entries) && entries.some((entry) => (
        typeof entry?.address === 'string' && entry.address.trim().length > 0
    ))) return true;
    return CONTACT_PROFILE_KEYS.some((key) => isNonEmptyProfileValue(profile?.[key]));
}
