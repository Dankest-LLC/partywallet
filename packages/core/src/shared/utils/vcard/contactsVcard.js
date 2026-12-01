// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { CONTACT_PROFILE_LIMITS, cleanProfileText, isEmail, isPhone, isWebsite } from '../../../schemas/contactProfile.js';
import { emailLabelFrom, phoneLabelFrom } from './vcardLabels.js';
import { parseProperty, splitStructured, splitVcards, unescapeText } from './vcardLines.js';

export const MAX_IMPORT_NAME_LENGTH = 200;
export const MAX_IMPORT_NOTES_LENGTH = 2_000;

const HANDLED = new Set(['BEGIN', 'END', 'VERSION', 'FN', 'N', 'ORG']);

function nameFrom(properties) {
    const text = (name) => properties.find((p) => p.name === name);
    const fn = cleanProfileText(unescapeText(text('FN')?.value ?? ''));
    if (fn) return fn;
    const parts = splitStructured(text('N')?.value ?? '');
    const fromN = cleanProfileText([parts[1], parts[2], parts[0]].filter(Boolean).join(' '));
    if (fromN) return fromN;
    const org = cleanProfileText(splitStructured(text('ORG')?.value ?? '')[0]);
    if (org) return org;
    return cleanProfileText(unescapeText(text('EMAIL')?.value ?? ''));
}

function labelOf(property, properties) {
    const group = property.group?.toLowerCase();
    const custom = group
        ? properties.find((p) => p.name === 'X-ABLABEL' && p.group?.toLowerCase() === group)
        : null;
    return [property.params.TYPE, custom?.value ?? ''];
}

function readCard(lines, card) {
    const properties = [];
    let dropped = 0;
    for (const line of lines) {
        try {
            properties.push(parseProperty(line));
        } catch {
            dropped += 1;
        }
    }

    const name = nameFrom(properties);
    if (!name) return { refusal: { card, reason: 'has no name' } };
    if (name.length > MAX_IMPORT_NAME_LENGTH) {
        return { refusal: { card, reason: `name is over ${MAX_IMPORT_NAME_LENGTH} characters` } };
    }

    const phones = [];
    const emails = [];
    const notes = [];
    let website = null;
    let sawWebsite = false;
    let kept = 0;

    const addPoint = (list, key, label, value, valid) => {
        const item = { label, value: cleanProfileText(unescapeText(value)) };
        if (list.length < CONTACT_PROFILE_LIMITS[key] && valid(item)) {
            list.push(item);
            kept += 1;
        } else {
            dropped += 1;
        }
    };

    for (const property of properties) {
        if (HANDLED.has(property.name)) continue;
        if (property.name === 'TEL') {
            addPoint(phones, 'phones', phoneLabelFrom(...labelOf(property, properties)), property.value, isPhone);
        } else if (property.name === 'EMAIL') {
            addPoint(emails, 'emails', emailLabelFrom(...labelOf(property, properties)), property.value, isEmail);
        } else if (property.name === 'URL') {
            if (!sawWebsite) {
                sawWebsite = true;
                const value = cleanProfileText(unescapeText(property.value));
                if (isWebsite(value)) {
                    website = value;
                    kept += 1;
                } else {
                    dropped += 1;
                }
            } else {
                dropped += 1;
            }
        } else if (property.name === 'NOTE') {
            notes.push(unescapeText(property.value).trim());
        } else if (property.name !== 'X-ABLABEL') {
            dropped += 1;
        }
    }

    const joined = notes.filter(Boolean).join('\n');
    const noteKept = joined.length > 0 && joined.length <= MAX_IMPORT_NOTES_LENGTH;
    if (noteKept) kept += 1;
    else if (notes.length > 0) dropped += 1;

    return {
        candidate: {
            card,
            name,
            notes: noteKept ? joined : '',
            entries: [],
            phones,
            emails,
            website,
            birthday: null,
            postalAddresses: [],
            photo: null,
            kept,
            dropped,
        },
    };
}

/**
 * @param {string} text
 * @returns {{ candidates: object[], refused: { card: number, reason: string }[] }}
 */
export function contactsFromVcard(text) {
    const candidates = [];
    const refused = [];
    splitVcards(text).forEach((lines, index) => {
        const { candidate, refusal } = readCard(lines, index + 1);
        if (candidate) candidates.push(candidate);
        else refused.push(refusal);
    });
    return { candidates, refused };
}
