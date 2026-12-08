// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md.

// regression: Chrome refuses import() in an MV3 service worker and Vite's
// preload helper reads `document`, which the worker lacks (broke Create wallet).
// Walk the static graph from background.js and fail on any non-allowlisted import().

import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(process.cwd());
const ENTRY = 'packages/extension/src/background.js';

// Known-unreachable sites: file -> { count, why }. A new import() in any listed file fails too.
const ALLOW = {
    'packages/party/src/brand/locales.js': { count: 7, why: 'locale loaders run only from setLocale, called only by pages' },
    'packages/core/src/notifications/NotificationService.js': { count: 1, why: 'pay-due path returns early in the worker (no buildCoinpayReview or openCoinpay passed)' },
    'packages/core/src/theme/applyTheme.js': { count: 4, why: 'theme loaders run only in pages' },
    'packages/core/src/shared/utils/wipeWalletStorage.js': { count: 3, why: 'called only from pages' },
    'packages/core/src/shared/components/ToastHost.jsx': { count: 1, why: 'toast host renders only in pages' },
};

function resolveSpec(root, from, spec) {
    let p;
    if (spec.startsWith('.')) p = path.resolve(path.dirname(from), spec);
    else if (spec.startsWith('@xchain-wallet/core/')) p = path.join(root, 'packages/core/src', spec.slice(20));
    else if (spec.startsWith('@xchain-wallet/party/')) p = path.join(root, 'packages/party/src', spec.slice(21));
    else return null;
    for (const c of [p, p + '.js', p + '.jsx', path.join(p, 'index.js')]) {
        if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
    }
    return null;
}

// Returns { files, sites: Map<relPath, string[]> } for every import() reachable from entry.
function walk(root, entry) {
    const seen = new Set();
    const sites = new Map();
    const note = (f, i, l, tag) => {
        const rel = path.relative(root, f);
        if (!sites.has(rel)) sites.set(rel, []);
        sites.get(rel).push(`${rel}:${i + 1}: ${tag}${l.trim().slice(0, 110)}`);
    };
    function visit(f) {
        if (seen.has(f)) return;
        seen.add(f);
        fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
            if (/^\s*(\*|\/\/|\/\*)/.test(l)) return;
            for (const m of l.matchAll(/(?:^|[^\w.])(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/g)) {
                const r = resolveSpec(root, f, m[1] || m[2]);
                if (r) visit(r);
            }
            for (const m of l.matchAll(/[^\w.@{<|:]\s*import\(\s*(['"`])([^'"`]+)\1/g)) {
                note(f, i, l, '');
                const r = resolveSpec(root, f, m[2]);
                if (r) visit(r);
            }
            for (const m of l.matchAll(/[^\w.]import\(\s*[^'"`\s)]/g)) note(f, i, l, '(computed) ');
        });
    }
    visit(path.join(root, entry));
    return { files: seen.size, sites };
}

function violations(sites) {
    const out = [];
    for (const [rel, list] of sites) {
        const allowed = ALLOW[rel];
        if (!allowed) out.push(...list);
        else if (list.length > allowed.count) out.push(`${rel}: ${list.length} import() sites, allowlist permits ${allowed.count}`, ...list);
    }
    return out;
}

const fixtures = [];
afterAll(() => fixtures.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

describe('service worker import graph has no dynamic import()', () => {
    it('background.js reaches no import() outside the allowlist', () => {
        const { files, sites } = walk(ROOT, ENTRY);
        expect(files).toBeGreaterThan(50);
        expect(violations(sites)).toEqual([]);
    });

    it('the walker flags a dynamic import() in a fixture graph naming the file', () => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-guard-'));
        fixtures.push(root);
        const put = (rel, body) => {
            fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
            fs.writeFileSync(path.join(root, rel), body);
        };
        put(ENTRY, "import { f } from '@xchain-wallet/core/flows/importMnemonic.js';\nf();\n");
        put('packages/core/src/flows/importMnemonic.js', "export async function f() {\n    const { A } = await import('../a.js');\n    return A;\n}\n");
        put('packages/core/src/a.js', 'export const A = 1;\n');
        const v = violations(walk(root, ENTRY).sites);
        expect(v.join('\n')).toContain('packages/core/src/flows/importMnemonic.js');
    });
});
