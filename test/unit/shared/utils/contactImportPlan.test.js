// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { planContactImport } from '../../../../packages/core/src/shared/utils/contactImportPlan.js';

const entry = (address) => ({ chain: 'bitcoin', address, label: '' });
const saved = (id, name, extra = {}) => ({ id, name, notes: '', entries: [], ...extra });
const card = (name, extra = {}) => ({ name, notes: '', entries: [], kept: 0, dropped: 0, ...extra });

describe('planContactImport', () => {
    it('plans New, Merge and Duplicate rows', () => {
        const ada = saved('ada', 'Ada', { phones: [{ label: 'home', value: '555 0100' }] });
        const plan = planContactImport([ada], [
            card('Grace'),
            card('Ada', { emails: [{ label: 'work', value: 'ada@example.com' }], kept: 1 }),
            card('Ada', { phones: [{ label: 'mobile', value: '(555) 0100' }], kept: 1 }),
        ]);
        expect(plan.map((row) => row.status)).toEqual(['New', 'Merge', 'Duplicate']);
        expect(plan.map((row) => row.include)).toEqual([true, true, false]);
    });

    it('lets a crypto match beat a name match and offers Keep both only by name', () => {
        const alice = saved('alice', 'Alice');
        const bob = saved('bob', 'Bob', { entries: [entry('held')] });
        const [row] = planContactImport([alice, bob], [card('Alice', { entries: [entry('held')], kept: 1 })]);
        expect(row).toMatchObject({ target: bob, matchedBy: 'address', choice: 'merge', canKeepBoth: false });
        expect(planContactImport([alice], [card('Alice')])[0].canKeepBoth).toBe(true);
    });

    it('merges a second card for one person into the first card', () => {
        const first = card('Ada', { phones: [{ label: 'home', value: '555 0100' }], kept: 1 });
        const [, second] = planContactImport([], [first, card('Ada', {
            emails: [{ label: 'home', value: 'ada@example.com' }], kept: 1,
        })]);
        expect(second).toMatchObject({ status: 'Merge', target: first, matchedBy: 'name', include: true });
        expect(second.added.emails).toBe(1);
    });

    it('drops an address held by another contact', () => {
        const ada = saved('ada', 'Ada', { entries: [entry('primary')] });
        const owner = saved('owner', 'Owner', { entries: [entry('held')] });
        const candidate = card('Ada', { entries: [entry('primary'), entry('held')], kept: 2 });
        const [row] = planContactImport([ada, owner], [candidate]);
        expect(row).toMatchObject({ status: 'Merge', target: ada, droppedAddresses: 1, kept: 1, dropped: 1 });
        expect(row.added.entries).toEqual([]);
    });

    it('does not match two people by postal address', () => {
        const postalAddresses = [{ label: 'home', street: '1 Main St' }];
        const plan = planContactImport([], [card('Ada', { postalAddresses }), card('Grace', { postalAddresses })]);
        expect(plan.map((row) => row.status)).toEqual(['New', 'New']);
    });

    it('matches NFKC names after removing blank glyphs and joiners', () => {
        const [row] = planContactImport([saved('ada', 'Ada')], [card(`A\u200C\u2800da`)]);
        expect(row).toMatchObject({ status: 'Duplicate', matchedBy: 'name' });
    });

    it('makes a differing birthday a Merge with one dropped', () => {
        const [row] = planContactImport([saved('ada', 'Ada', { birthday: '1815-12-10' })], [
            card('Ada', { birthday: '1816-12-10', kept: 1 }),
        ]);
        expect(row).toMatchObject({ status: 'Merge', conflicts: ['birthday'], kept: 0, dropped: 1 });
    });

    it('starts an address-adding saved-contact Merge excluded', () => {
        const [row] = planContactImport([saved('ada', 'Ada')], [card('Ada', { entries: [entry('new')], kept: 1 })]);
        expect(row).toMatchObject({ status: 'Merge', addsAddress: true, include: false });
    });

    it('plans 500 candidates against 1,000 contacts in under 200 ms', () => {
        const existing = Array.from({ length: 1_000 }, (_, i) => saved(String(i), `Person ${i}`, { entries: [entry(`a${i}`)] }));
        const candidates = Array.from({ length: 500 }, (_, i) => card(`Person ${i}`, { phones: [{ label: 'home', value: `555${i}` }] }));
        const started = performance.now();
        expect(planContactImport(existing, candidates)).toHaveLength(500);
        expect(performance.now() - started).toBeLessThan(200);
    });
});
