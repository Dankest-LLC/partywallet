// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import walletRequests from '../../../../packages/connect/wallet-requests.json';

const bridgeSpecSource = readFileSync(
    join(process.cwd(), 'packages/connect/src/index.ts'),
    'utf8',
);

function interfaceFields(name) {
    const match = bridgeSpecSource.match(
        new RegExp(`export interface ${name}[^\\{]*\\{([\\s\\S]*?)\\n\\}`),
    );
    expect(match, `${name} interface is present`).not.toBeNull();
    return [...match[1].matchAll(/^ {4}(\w+)\??:/gm)]
        .map((field) => field[1])
        .sort();
}

describe('published request shape parity', () => {
    it('keeps signMessage result fields aligned', () => {
        expect(interfaceFields('SignMessageSuccess')).toEqual(
            Object.keys(walletRequests.methods.signMessage.result.properties).sort(),
        );
    });

    it('keeps signAction request fields aligned', () => {
        expect(interfaceFields('SignActionParams')).toEqual(
            Object.keys(walletRequests.methods.signAction.params.properties).sort(),
        );
    });

    it('keeps login request and result fields aligned', () => {
        const login = walletRequests.methods.login;
        expect(interfaceFields('SignInParams')).toEqual(
            Object.keys(login.params.properties).sort(),
        );
        expect(interfaceFields('SignInSuccess')).toEqual(
            Object.keys(login.result.properties).sort(),
        );
        expect(interfaceFields('SignInAddressProof')).toEqual(
            Object.keys(login.result.properties.addresses.items.properties).sort(),
        );
        // Request links require a relying-party nonce, while the injected
        // provider accepts omission and lets the wallet generate one.
        expect(login.params.required).toContain('nonce');
        expect(bridgeSpecSource).toMatch(/^ {4}nonce\?: string;/m);
    });
});
