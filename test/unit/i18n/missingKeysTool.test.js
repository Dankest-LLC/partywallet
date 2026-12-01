// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { DICTIONARIES } from '../../../packages/core/src/i18n/store.js';

const englishModules = import.meta.glob(
    [
        '../../../packages/core/src/i18n/locales/en/*.js',
        '!../../../packages/core/src/i18n/locales/en/index.js',
    ],
    { eager: true },
);
const spanishModules = import.meta.glob(
    [
        '../../../packages/core/src/i18n/locales/es/*.js',
        '!../../../packages/core/src/i18n/locales/es/index.js',
    ],
    { eager: true, import: 'default' },
);
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const tool = resolve(repoRoot, 'tools/i18n/missing-keys.mjs');
const spanish = Object.assign({}, ...Object.values(spanishModules));
const expectedMissing = Object.keys(DICTIONARIES.en)
    .filter((key) => !Object.hasOwn(spanish, key))
    .sort();

function run(...args) {
    return execFileSync(process.execPath, [tool, ...args], {
        cwd: repoRoot,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
    });
}

function outputLines(output) {
    return output === '' ? [] : output.trimEnd().split('\n');
}

describe('missing-keys tool', () => {
    it('prints the sorted Spanish keys that are absent', () => {
        expect(Object.keys(englishModules).length).toBeGreaterThan(0);
        expect(outputLines(run('es'))).toEqual(expectedMissing);
    });

    it('prints only the missing Spanish key count with --count', () => {
        expect(run('es', '--count')).toBe(`${expectedMissing.length}\n`);
    });

    it('reports no missing English keys', () => {
        expect(run('en')).toBe('');
        expect(run('en', '--count')).toBe('0\n');
    });

    it('exits 2 for an unknown locale', () => {
        expect.assertions(2);
        try {
            run('xx');
        } catch (error) {
            expect(error.status).toBe(2);
            expect(error.stderr).toContain('Unknown locale: xx');
        }
    });

    it('exits 2 when the locale argument is missing', () => {
        expect.assertions(2);
        try {
            run();
        } catch (error) {
            expect(error.status).toBe(2);
            expect(error.stderr).toContain('Missing locale argument');
        }
    });
});
