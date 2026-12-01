// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { BLANK_GLYPHS } from './textHardening.js';
import { entryKey, nameKey, withProfileAdded } from './contactMerge.js';

const JOINERS = /[\u200C\u200D]/g;

const matchNameKey = (name) => nameKey(
    String(name ?? '').normalize('NFKC').replace(BLANK_GLYPHS, '').replace(JOINERS, ''),
);

const hasAdditions = (added) => added.entries.length > 0
    || added.phones > 0
    || added.emails > 0
    || added.postalAddresses > 0
    || added.website
    || added.birthday
    || added.notes
    || added.photo;

function shiftedCounts(candidate, extraDropped) {
    return {
        kept: Math.max(0, Number(candidate?.kept ?? 0) - extraDropped),
        dropped: Number(candidate?.dropped ?? 0) + extraDropped,
    };
}

export function planContactImport(existing, candidates) {
    const byEntry = new Map();
    const byName = new Map();
    const addToMaps = (state, contact) => {
        const name = matchNameKey(contact?.name);
        if (name && !byName.has(name)) byName.set(name, state);
        for (const entry of contact?.entries ?? []) {
            const key = entryKey(entry);
            if (key !== '|' && !byEntry.has(key)) byEntry.set(key, state);
        }
    };

    for (const contact of existing ?? []) {
        const state = { target: contact, record: contact, saved: true, hasPhoto: Boolean(contact?.look?.image) };
        addToMaps(state, contact);
    }

    const plan = [];
    for (const [index, candidate] of (candidates ?? []).entries()) {
        let state = null;
        for (const entry of candidate?.entries ?? []) {
            state = byEntry.get(entryKey(entry)) ?? null;
            if (state) break;
        }
        const matchedBy = state ? 'address' : 'name';
        if (!state) state = byName.get(matchNameKey(candidate?.name)) ?? null;

        if (!state) {
            const { added } = withProfileAdded({ entries: [] }, candidate);
            added.photo = Boolean(candidate?.photo);
            const row = {
                index,
                candidate,
                status: 'New',
                target: null,
                matchedBy: null,
                include: true,
                choice: 'new',
                canKeepBoth: false,
                added,
                conflicts: [],
                droppedAddresses: 0,
                addsAddress: false,
                ...shiftedCounts(candidate, added.overCap),
            };
            plan.push(row);
            state = { target: candidate, record: candidate, saved: false, hasPhoto: Boolean(candidate?.photo) };
            addToMaps(state, candidate);
            continue;
        }

        let droppedAddresses = 0;
        const entries = [];
        for (const entry of candidate?.entries ?? []) {
            const owner = byEntry.get(entryKey(entry));
            if (owner && owner !== state) droppedAddresses += 1;
            else entries.push(entry);
        }
        const { record, added, conflicts } = withProfileAdded(state.record, { ...candidate, entries });
        added.photo = Boolean(candidate?.photo) && !state.hasPhoto;
        const extraDropped = droppedAddresses + conflicts.length + added.overCap;
        const addsAddress = state.saved && added.entries.length > 0;
        const status = hasAdditions(added) || extraDropped > 0 ? 'Merge' : 'Duplicate';
        const row = {
            index,
            candidate,
            status,
            target: state.target,
            matchedBy,
            include: status !== 'Duplicate' && !addsAddress,
            choice: 'merge',
            canKeepBoth: matchedBy === 'name',
            added,
            conflicts,
            droppedAddresses,
            addsAddress,
            ...shiftedCounts(candidate, extraDropped),
        };
        plan.push(row);
        state.record = record;
        state.hasPhoto ||= Boolean(candidate?.photo);
        addToMaps(state, { ...candidate, entries });
    }
    return plan;
}
