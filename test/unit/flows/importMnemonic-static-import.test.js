// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md.

// regression: the extension service worker runs importMnemonic for Create
// wallet. A dynamic import() there makes Vite emit its preload helper, which
// reads `document` (absent in a service worker) and fails every create.
// The flow must reach the FreeWallet adapter through a static import.

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const FLOW = path.resolve(process.cwd(), 'packages/core/src/flows/importMnemonic.js');

describe('importMnemonic service-worker safety', () => {
    it('has no dynamic import() the service worker would route through the document preload helper', () => {
        const code = fs.readFileSync(FLOW, 'utf8')
            .split('\n')
            .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
            .join('\n');
        expect(code).not.toMatch(/\bimport\s*\(/);
    });
});
