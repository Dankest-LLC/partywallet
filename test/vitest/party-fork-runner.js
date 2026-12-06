// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { TestRunner } from 'vitest';
import { getPartyForkExpectation } from './party-fork-expectations.js';

function markExpectedTests(task) {
    if (task.type === 'test') {
        const expectation = getPartyForkExpectation(task.file.filepath, task.name);
        if (expectation) {
            task.mode = 'skip';
            task.result = { state: 'skip', note: expectation.reason };
        }
        return;
    }

    task.tasks.forEach(markExpectedTests);
}

export default class PartyForkRunner extends TestRunner {
    onCollected(files) {
        files.forEach(markExpectedTests);
    }
}
