// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it, vi } from 'vitest';

const values = vi.hoisted(() => ({
    submitted: '1FWDonkMbC6hL64JiysuggHnUAw2CKWszs',
    collision: '1FwDonkMbC6hL64JiysuggHnUAw2CKWszs',
}));

vi.mock('../../../packages/core/src/shared/utils/addressValidation.js', async (importOriginal) => {
    const real = await importOriginal();
    return {
        ...real,
        isValidAddressAnyNetwork: (address) => (
            address === values.collision || real.isValidAddressAnyNetwork(address)
        ),
    };
});

const { reconcileStoredList } = await import('../../../packages/core/src/airdrop/parseRecipients.js');

describe('reconcileStoredList indexer identity collisions', () => {
    it('does not fold a different valid base58 spelling onto the submitted address', () => {
        const out = reconcileStoredList([values.submitted], [values.collision]);

        expect(out.missing).toEqual([values.submitted]);
        expect(out.unexpected).toEqual([values.collision]);
        expect(out.ok).toBe(false);
    });
});
