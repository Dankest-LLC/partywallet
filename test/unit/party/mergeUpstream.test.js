// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import { keepOurVersionLines } from '../../../tools/party/merge-upstream.mjs';

describe('merge-upstream version lines', () => {
    it('keeps our side of a version-only conflict', () => {
        const text = [
            '{',
            '<<<<<<< HEAD',
            '    "version": "0.2.0",',
            '=======',
            '    "version": "0.344.0",',
            '>>>>>>> upstream/develop',
            '    "private": true',
            '}',
        ].join('\n');
        expect(keepOurVersionLines(text)).toEqual({
            text: '{\n    "version": "0.2.0",\n    "private": true\n}',
            unresolved: 0,
        });
    });

    it('keeps the buildInfo seam and leaves any other conflict for a person', () => {
        const text = [
            '<<<<<<< HEAD',
            "// PartyWallet fork seam: PartyWallet's own release number; tools/party/merge-upstream.mjs keeps it on merges.",
            "export const WALLET_VERSION = '0.2.0';",
            '=======',
            "export const WALLET_VERSION = '0.344.0';",
            '>>>>>>> upstream/develop',
            '<<<<<<< HEAD',
            "const host = 'partywallet.io';",
            '=======',
            "const host = 'xchain.io';",
            '>>>>>>> upstream/develop',
        ].join('\n');
        const result = keepOurVersionLines(text);
        expect(result.unresolved).toBe(1);
        expect(result.text).toContain("export const WALLET_VERSION = '0.2.0';");
        expect(result.text).not.toContain("'0.344.0'");
        expect(result.text).toContain("const host = 'xchain.io';");
    });

    it('keeps our rebranded lines when upstream only bumped the version in that hunk', () => {
        const text = [
            '<<<<<<< HEAD',
            '    "name": "PartyWallet",',
            '    "version": "0.2.0",',
            '||||||| merged common ancestors',
            '    "name": "XChain Wallet",',
            '    "version": "0.343.1",',
            '=======',
            '    "name": "XChain Wallet",',
            '    "version": "0.344.0",',
            '>>>>>>> upstream/develop',
        ].join('\n');
        expect(keepOurVersionLines(text)).toEqual({
            text: '    "name": "PartyWallet",\n    "version": "0.2.0",',
            unresolved: 0,
        });
    });

    it('leaves a hunk where upstream changed a non-version line', () => {
        const text = [
            '<<<<<<< HEAD',
            '    "name": "PartyWallet",',
            '||||||| merged common ancestors',
            '    "name": "XChain Wallet",',
            '=======',
            '    "name": "XChain Wallet 2",',
            '>>>>>>> upstream/develop',
        ].join('\n');
        expect(keepOurVersionLines(text).unresolved).toBe(1);
    });
});
