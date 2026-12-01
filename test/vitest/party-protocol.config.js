// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
    root: repoRoot,
    test: {
        environment: 'node',
        include: [
            'test/unit/protocol-api/**/*.test.{js,ts}',
            'test/unit/protocol-counterparty/**/*.test.{js,ts}',
            'test/unit/protocol-dogeparty/**/*.test.{js,ts}',
        ],
        exclude: ['node_modules/**'],
        globals: false,
        pool: 'forks',
        maxWorkers: 4,
        testTimeout: 20_000,
    },
});
