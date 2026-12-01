// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sendSource = readFileSync(
    'packages/core/src/shared/routes/Send.jsx',
    'utf8',
);

describe('Send completion explorer link', () => {
    it('classifies native sends for the shared explorer URL policy', () => {
        const doneStage = sendSource.slice(
            sendSource.indexOf("if (stage === 'done')"),
            sendSource.indexOf('const sentAmount', sendSource.indexOf("if (stage === 'done')")),
        );

        expect(doneStage).toContain('protocolData: !isNativeSend');
    });
});
