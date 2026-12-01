// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import { partyCarrierPlan } from '../../../../packages/party/src/sdk/partyCarriers.js';

const SOURCE = '02' + '11'.repeat(32);
const OTHER = '03' + '22'.repeat(32);
const DATA_A = '02' + '33'.repeat(32);
const DATA_B = '03' + '44'.repeat(32);

function multisig(required, keys) {
    const bytes = [0x50 + required];
    for (const key of keys) bytes.push(33, ...Buffer.from(key, 'hex'));
    bytes.push(0x50 + keys.length, 0xae);
    return Uint8Array.from(bytes);
}

describe('PartyWallet protocol carriers', () => {
    it('accepts a 1-of-3 carrier that holds the sender key', () => {
        const plan = partyCarrierPlan([{ scriptPubKey: multisig(1, [DATA_A, DATA_B, SOURCE]), value: 1000n }], 'counterparty', { sourcePublicKey: SOURCE });
        expect(plan.encoding).toBe('MULTISIGN');
        expect(plan.outputs).toHaveLength(1);
    });

    it('refuses a carrier whose keys leave out the sender, so its dust cannot go to someone else', () => {
        expect(partyCarrierPlan([{ scriptPubKey: multisig(1, [DATA_A, DATA_B, OTHER]), value: 1000n }], 'counterparty', { sourcePublicKey: SOURCE })).toBeNull();
    });

    it('refuses a 2-of-3 output even when it holds the sender key', () => {
        expect(partyCarrierPlan([{ scriptPubKey: multisig(2, [DATA_A, SOURCE, OTHER]), value: 1000n }], 'counterparty', { sourcePublicKey: SOURCE })).toBeNull();
    });

    it('refuses a carrier above the protocol dust ceiling', () => {
        expect(partyCarrierPlan([{ scriptPubKey: multisig(1, [DATA_A, DATA_B, SOURCE]), value: 1001n }], 'counterparty', { sourcePublicKey: SOURCE })).toBeNull();
    });

    it('refuses multisig carriers when the sender key is unknown', () => {
        expect(partyCarrierPlan([{ scriptPubKey: multisig(1, [DATA_A, DATA_B, SOURCE]), value: 1000n }], 'counterparty')).toBeNull();
    });
});
