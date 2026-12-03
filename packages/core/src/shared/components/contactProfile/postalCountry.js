// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { COUNTRY_OPTIONS, countryNameFor } from '../../utils/countryCodes.js';

export const KEEP_COUNTRY = 'keep';

export function postalCountryValue(row) {
    if (countryNameFor(row.countryCode)) return row.countryCode;
    return row.country.trim() ? KEEP_COUNTRY : '';
}

export function postalCountryOptions(row) {
    if (postalCountryValue(row) !== KEEP_COUNTRY) return COUNTRY_OPTIONS;
    const option = Object.freeze({ value: KEEP_COUNTRY, label: row.country.trim() });
    return Object.freeze([option, ...COUNTRY_OPTIONS]);
}

export function withPostalCountry(row, value) {
    const country = countryNameFor(value);
    if (country) return { ...row, countryCode: value, country };
    if (value === '') return { ...row, countryCode: '', country: '' };
    return { ...row };
}
