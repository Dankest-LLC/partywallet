// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md.

import {
    CONTACT_PROFILE_KEYS,
    CONTACT_PROFILE_LIMITS,
    cleanProfileText,
    isBirthday,
    isEmail,
    isPhone,
    isWebsite,
    normalizeContactProfile,
} from '../../../schemas/contactProfile.js';

export const PROFILE_KINDS = Object.freeze([
    'phone', 'email', 'postal', 'website', 'birthday',
]);

const POSTAL_FIELDS = Object.freeze([
    'label', 'recipient', 'street', 'extended', 'locality', 'region',
    'postalCode', 'country', 'countryCode',
]);

const POSTAL_TEXT_FIELDS = Object.freeze([
    'recipient', 'street', 'extended', 'locality', 'region', 'postalCode', 'country',
]);

function stringPart(value) {
    return typeof value === 'string' ? value : '';
}

function unpad(value) {
    return value.replace(/^0+(?=\d)/, '');
}

function valueRows(rows, kind) {
    if (!Array.isArray(rows)) return [];
    return rows.map((row, index) => ({
        key: `${kind}-${index}`,
        label: stringPart(row?.label),
        value: stringPart(row?.value),
    }));
}

function postalRows(rows) {
    if (!Array.isArray(rows)) return [];
    return rows.map((row, index) => Object.fromEntries([
        ['key', `postal-${index}`],
        ...POSTAL_FIELDS.map((field) => [field, stringPart(row?.[field])]),
    ]));
}

function birthdayRow(value) {
    if (typeof value !== 'string') return null;
    const match = /^(?:(\d+)-|--)(\d{2})-(\d{2})$/.exec(value);
    if (!match) return null;
    return {
        key: 'birthday-0',
        day: unpad(match[3]),
        month: unpad(match[2]),
        year: match[1] === undefined ? '' : unpad(match[1]),
    };
}

export function profileFormState(contact = {}) {
    return {
        phones: valueRows(contact?.phones, 'phone'),
        emails: valueRows(contact?.emails, 'email'),
        postalAddresses: postalRows(contact?.postalAddresses),
        website: typeof contact?.website === 'string'
            ? { key: 'website-0', value: contact.website }
            : null,
        birthday: birthdayRow(contact?.birthday),
    };
}

function rowsWithoutKeys(rows) {
    if (!Array.isArray(rows)) return [];
    return rows.map((row) => {
        const value = { ...row };
        delete value.key;
        return value;
    });
}

function birthdayValue(birthday) {
    const day = stringPart(birthday?.day).trim();
    const month = stringPart(birthday?.month).trim();
    if (!day || !month) return undefined;
    const year = stringPart(birthday?.year).trim();
    return `${year ? `${year.padStart(4, '0')}-` : '--'}${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

export function profileFromForm(state = {}) {
    const profile = {
        phones: rowsWithoutKeys(state?.phones),
        emails: rowsWithoutKeys(state?.emails),
        postalAddresses: rowsWithoutKeys(state?.postalAddresses),
        website: stringPart(state?.website?.value),
        birthday: birthdayValue(state?.birthday),
    };
    const normalized = normalizeContactProfile(profile);
    return Object.fromEntries(CONTACT_PROFILE_KEYS
        .filter((key) => Object.hasOwn(normalized, key))
        .map((key) => [key, normalized[key]]));
}

export function addableKinds(state = {}) {
    const counts = {
        phone: Array.isArray(state?.phones) ? state.phones.length : 0,
        email: Array.isArray(state?.emails) ? state.emails.length : 0,
        postal: Array.isArray(state?.postalAddresses) ? state.postalAddresses.length : 0,
        website: state?.website ? 1 : 0,
        birthday: state?.birthday ? 1 : 0,
    };
    const caps = {
        phone: CONTACT_PROFILE_LIMITS.phones,
        email: CONTACT_PROFILE_LIMITS.emails,
        postal: CONTACT_PROFILE_LIMITS.postalAddresses,
        website: 1,
        birthday: 1,
    };
    return PROFILE_KINDS.filter((kind) => counts[kind] < caps[kind]);
}

function pointErrorCodes(errors, rows, kind, predicate) {
    if (!Array.isArray(rows)) return;
    rows.forEach((row, index) => {
        const value = cleanProfileText(row?.value);
        const max = CONTACT_PROFILE_LIMITS[kind];
        const field = `profile-${kind}-${index}`;
        if (value.length > max) {
            errors[field] = { code: 'tooLong', max };
        } else if (!predicate({ label: 'other', value })) {
            errors[field] = { code: kind };
        }
    });
}

export function profileFormErrorCodes(state = {}, { year = new Date().getFullYear() } = {}) {
    const errors = {};
    pointErrorCodes(errors, state?.phones, 'phone', isPhone);
    pointErrorCodes(errors, state?.emails, 'email', isEmail);

    if (Array.isArray(state?.postalAddresses)) {
        state.postalAddresses.forEach((row, index) => {
            const values = POSTAL_TEXT_FIELDS.map((part) => [
                part, cleanProfileText(row?.[part]),
            ]);
            values.forEach(([part, value]) => {
                const max = CONTACT_PROFILE_LIMITS[part];
                if (value.length > max) {
                    errors[`profile-postal-${index}-${part}`] = { code: 'tooLong', max };
                }
            });
            if (values.every(([, value]) => value.length === 0)) {
                errors[`profile-postal-${index}-street`] = { code: 'postalEmpty' };
            }
        });
    }

    if (state?.website !== null && state?.website !== undefined) {
        const value = cleanProfileText(state.website?.value);
        const max = CONTACT_PROFILE_LIMITS.website;
        if (value.length > max) {
            errors['profile-website'] = { code: 'tooLong', max };
        } else if (!isWebsite(value)) {
            errors['profile-website'] = { code: 'website' };
        }
    }

    if (state?.birthday !== null && state?.birthday !== undefined) {
        const birthday = {
            day: cleanProfileText(state.birthday?.day),
            month: cleanProfileText(state.birthday?.month),
            year: cleanProfileText(state.birthday?.year),
        };
        const value = birthdayValue(birthday);
        if (!value || !isBirthday(value) || (birthday.year && Number(birthday.year) > year)) {
            errors['profile-birthday'] = { code: 'birthday' };
        }
    }

    return errors;
}
