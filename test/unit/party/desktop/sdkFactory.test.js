// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import mainSource from '../../../../packages/desktop/main/index.js?raw';

describe('PartyWallet desktop data source', () => {
    it('builds the main-process registry with the protocol-backed factory', () => {
        expect(mainSource).toContain("import { createPartySdkFactory } from '@partywallet/party/sdk/createPartySdkFactory.js';");
        expect(mainSource).toContain('const REAL_SDK_FACTORY = createPartySdkFactory(XChainSDK);');
        expect(mainSource).not.toContain('const REAL_SDK_FACTORY = sdkLib.adaptXChainSDK(XChainSDK);');
        expect(mainSource).toContain('sdkFactory: REAL_SDK_FACTORY');
    });
});
