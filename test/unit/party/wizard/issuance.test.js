// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import { mapPartyActionRequest } from '../../../../packages/party/src/sdk/partyActions.js';
import {
    partyAssetNameError,
    partyIssueActionParams,
    partyIssueMimeTypeError,
    partyIssueSupportsMimeType,
    partyIssueTypeFees,
} from '../../../../packages/party/src/wizard/issuance.js';

describe('PartyWallet issuance policy', () => {
    it.each([
        ['PEPE', false],
        ['ZZZZZZZZZZZZ', false],
        ['A95428956661682177', false],
        ['PEPE.child_1', true],
    ])('accepts protocol asset name %s', (name, allowSubasset) => {
        expect(partyAssetNameError(name, { allowSubasset })).toBeNull();
    });

    it.each([
        'ABC',
        'ABCDEFGHIJKLM',
        'ASSET',
        'pepe',
        'A95428956661682176',
        'A01',
        'A18446744073709551616',
    ])('rejects unsupported asset name %s', (name) => {
        expect(partyAssetNameError(name)).toEqual(expect.any(String));
    });

    it('enforces the selected asset kind', () => {
        expect(partyAssetNameError('PEPE', { kind: 'named' })).toBeNull();
        expect(partyAssetNameError('A95428956661682177', { kind: 'named' })).toEqual(expect.any(String));
        expect(partyAssetNameError('A95428956661682177', { kind: 'numeric' })).toBeNull();
        expect(partyAssetNameError('PEPE', { kind: 'numeric' })).toEqual(expect.any(String));
        expect(partyAssetNameError('PEPE.child', { kind: 'subasset', allowSubasset: true })).toBeNull();
    });

    it('reports the measured fee for every asset type and protocol', () => {
        expect(partyIssueTypeFees('bitcoin-mainnet')).toEqual({
            named: '0.5 XCP',
            subasset: 'free',
            numeric: 'free',
        });
        expect(partyIssueTypeFees('dogecoin-mainnet')).toEqual({
            named: '0.5 XDP',
            subasset: '0.25 XDP',
            numeric: '0.10 XDP',
        });
    });

    it('emits a valid MIME type only for Counterparty issuance', () => {
        expect(partyIssueSupportsMimeType('bitcoin-mainnet')).toBe(true);
        expect(partyIssueSupportsMimeType('dogecoin-mainnet')).toBe(false);
        expect(partyIssueMimeTypeError('application/json')).toBeNull();
        expect(partyIssueMimeTypeError('not a mime type')).toEqual(expect.any(String));
        expect(partyIssueActionParams({
            tick: 'PEPE',
            description: 'Protocol asset',
            mimeType: 'application/json',
            chainId: 'bitcoin-mainnet',
        })).toMatchObject({ MIME_TYPE: 'application/json' });
        expect(partyIssueActionParams({
            tick: 'PEPE',
            description: 'Protocol asset',
            mimeType: 'application/json',
            chainId: 'dogecoin-mainnet',
        })).not.toHaveProperty('MIME_TYPE');
    });

    it('drops every XChain-only issue field by construction', () => {
        expect(partyIssueActionParams({
            tick: 'PEPE',
            quantity: '10',
            divisible: false,
            lock: true,
            description: 'Protocol asset',
            transferDestination: 'destination',
            maxSupply: '100',
            callbackBlock: '99',
        })).toEqual({
            VERSION: '0',
            TICK: 'PEPE',
            DECIMALS: '0',
            MINT_SUPPLY: '10',
            LOCK_MAX_SUPPLY: '1',
            DESCRIPTION: 'Protocol asset',
            TRANSFER: 'destination',
        });
    });

    it.each(['counterparty', 'dogeparty'])('maps the %s wizard payload to protocol issuance', async (protocol) => {
        const params = partyIssueActionParams({
            tick: 'PEPE',
            quantity: '1.25',
            divisible: true,
            lock: true,
            description: 'Protocol asset',
            transferDestination: 'destination',
        });
        await expect(mapPartyActionRequest({
            actionData: { action: 'ISSUE', params },
            query: {},
            config: { protocol },
            source: 'source',
        })).resolves.toEqual({
            method: 'issuance',
            params: {
                asset: 'PEPE',
                quantity: 125000000n,
                divisible: true,
                lock: true,
                description: 'Protocol asset',
                transfer_destination: 'destination',
            },
        });
    });
});
