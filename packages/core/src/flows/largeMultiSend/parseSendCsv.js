// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { classifyRecipients } from '../../airdrop/parseRecipients.js';
import { parseCsvRecords } from '../../shared/utils/csv.js';
import {
    amountEntryProblem,
    decimalToBaseUnits,
    sumDecimalStrings,
} from '../../shared/utils/amountFormat.js';

function withoutTrailingEmptyCells(cells) {
    const trimmed = cells.map((cell) => cell.trim());
    while (trimmed.length > 0 && trimmed.at(-1) === '') trimmed.pop();
    return trimmed;
}

function divisibilityFor(divisibilityByTick, tick) {
    let raw;
    if (divisibilityByTick instanceof Map) {
        raw = divisibilityByTick.get(tick);
    } else if (typeof divisibilityByTick === 'function') {
        raw = divisibilityByTick(tick);
    } else if (divisibilityByTick && typeof divisibilityByTick === 'object') {
        raw = divisibilityByTick[tick];
        if (raw === undefined) raw = divisibilityByTick[tick.toLowerCase()];
    }
    if (raw === null || raw === undefined || raw === '') return null;
    const value = Number(raw);
    return Number.isInteger(value) && value >= 0 && value <= 100 ? value : null;
}

function addressResult(address, chain, cache) {
    if (cache.has(address)) return cache.get(address);
    const classified = classifyRecipients([address], chain);
    const result = classified.valid.length === 1
        ? { address: classified.valid[0], reason: null }
        : {
            address,
            reason: classified.wrongNetwork.length > 0
                ? 'Address is for a different network.'
                : 'Address is invalid.',
        };
    cache.set(address, result);
    return result;
}

function amountReason(amount, tick, divisibility) {
    const problem = amountEntryProblem(amount);
    if (problem === 'empty') return 'Amount is required.';
    if (problem === 'shape') return 'Amount must be a positive decimal.';
    if (problem === 'zero') return 'Amount must be greater than zero.';
    if (divisibility === null) return `No divisibility is available for ${tick}.`;
    const fractionLength = amount.split('.')[1]?.length ?? 0;
    if (fractionLength > divisibility || decimalToBaseUnits(amount, divisibility) === null) {
        return `${tick} supports at most ${divisibility} decimal place${divisibility === 1 ? '' : 's'}.`;
    }
    return null;
}

function summarize(rows) {
    const amountsByTick = new Map();
    const duplicateGroups = new Map();
    for (const row of rows) {
        const amounts = amountsByTick.get(row.tick) || [];
        amounts.push(row.amount);
        amountsByTick.set(row.tick, amounts);

        const key = `${row.address}\u0000${row.tick}`;
        const group = duplicateGroups.get(key);
        if (group) group.lines.push(row.line);
        else duplicateGroups.set(key, { address: row.address, tick: row.tick, lines: [row.line] });
    }
    return {
        duplicates: [...duplicateGroups.values()].filter(({ lines }) => lines.length > 1),
        totals: Object.fromEntries(
            [...amountsByTick].map(([tick, amounts]) => [tick, sumDecimalStrings(amounts)]),
        ),
    };
}

/**
 * Parse two-column and three-column send-list CSV records.
 *
 * @param {string} text
 * @param {object} options
 * @param {object|null} options.chain
 * @param {string} options.defaultTick
 * @param {object|Map<string, number>|((tick: string) => number)} options.divisibilityByTick
 * @returns {{ rows: Array<{ line: number, address: string, tick: string, amount: string }>,
 *   invalid: Array<{ line: number, reason: string }>,
 *   duplicates: Array<{ address: string, tick: string, lines: number[] }>,
 *   totals: Record<string, string> }}
 */
export function parseSendCsv(text, {
    chain = null,
    defaultTick = '',
    divisibilityByTick = {},
} = {}) {
    const input = String(text ?? '').replace(/^\uFEFF/, '');
    const records = parseCsvRecords(input);
    const rows = [];
    const invalid = [];
    const cache = new Map();
    const fallbackTick = String(defaultTick ?? '').trim().toUpperCase();
    let seenContent = false;

    for (const record of records) {
        const cells = withoutTrailingEmptyCells(record.cells);
        if (cells.length === 0) continue;
        if (!seenContent) {
            seenContent = true;
            if (cells[0].toLowerCase() === 'address') continue;
        }
        if (cells.length !== 2 && cells.length !== 3) {
            invalid.push({
                line: record.line,
                reason: `Expected address,amount or address,tick,amount; found ${cells.length} values.`,
            });
            continue;
        }

        const address = cells[0];
        const tick = String(cells.length === 2 ? fallbackTick : cells[1]).trim().toUpperCase();
        const amount = String(cells.at(-1)).trim();
        if (!tick) {
            invalid.push({ line: record.line, reason: 'Token is required.' });
            continue;
        }
        const checkedAddress = addressResult(address, chain, cache);
        if (checkedAddress.reason) {
            invalid.push({ line: record.line, reason: checkedAddress.reason });
            continue;
        }
        const reason = amountReason(amount, tick, divisibilityFor(divisibilityByTick, tick));
        if (reason) {
            invalid.push({ line: record.line, reason });
            continue;
        }
        rows.push({ line: record.line, address: checkedAddress.address, tick, amount });
    }

    return { rows, invalid, ...summarize(rows) };
}

/**
 * Sum repeated address-and-token rows into their first occurrence.
 *
 * @param {ReturnType<typeof parseSendCsv>} parsed
 * @returns {ReturnType<typeof parseSendCsv>}
 */
export function mergeDuplicates(parsed) {
    const sourceRows = Array.isArray(parsed?.rows) ? parsed.rows : [];
    const merged = [];
    const byKey = new Map();
    for (const row of sourceRows) {
        const key = `${row.address}\u0000${row.tick}`;
        const index = byKey.get(key);
        if (index === undefined) {
            byKey.set(key, merged.length);
            merged.push({ ...row });
        } else {
            const first = merged[index];
            merged[index] = { ...first, amount: sumDecimalStrings([first.amount, row.amount]) };
        }
    }
    const summary = summarize(merged);
    return {
        ...parsed,
        rows: merged,
        invalid: Array.isArray(parsed?.invalid) ? [...parsed.invalid] : [],
        duplicates: summary.duplicates,
        totals: summary.totals,
    };
}
