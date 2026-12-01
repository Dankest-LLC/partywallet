// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../../packages/core/src/branding/branding.js', () => ({}));

import { cameraErrorText } from '../../../../packages/core/src/ui/QrScanner.jsx';

describe('PartyWallet QR scanner branding', () => {
    it('brands camera guidance without depending on upstream branding exports', () => {
        expect(cameraErrorText({ name: 'NotAllowedError' })).toContain('PartyWallet');
    });
});
