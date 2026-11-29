// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';
import { ChainRegistry } from '../../../packages/core/src/registry/index.js';
import { addCustomChain, replaceCustomChain } from '../../../packages/core/src/flows/customChains.js';

const DESCRIPTOR = Object.freeze({
    id: 'forkcoin-regtest',
    coin: 'forkcoin',
    displayName: 'ForkCoin Regtest',
    networkKind: 'regtest',
    color: '#A1B2C3',
    icon: '',
    derivationPaths: { p2pkh: "m/44'/0'/A'/C/I" },
    addressTypes: ['p2pkh'],
    defaultAddressType: 'p2pkh',
    feeStrategy: {
        unit: 'sats-per-kbyte',
        supportedStrategies: ['low', 'normal', 'fast'],
        defaultStrategy: 'normal',
        rbfSupported: false,
    },
    supportedActions: ['SEND'],
    uriScheme: 'forkcoin',
    wifVersionByte: 0xef,
    explorer: { defaultUrl: 'http://127.0.0.1', defaultPort: 18080 },
    encoder: { defaultUrl: 'http://127.0.0.1', defaultPort: 18081 },
    hub: { defaultUrl: 'http://127.0.0.1', defaultPort: 18082 },
    adsDonationAddress: 'PLACEHOLDER_REPLACE_BEFORE_MAINNET',
});

function vaultStub(addresses = []) {
    let stored = { schemaVersion: 2 };
    return {
        settings: {
            get: async () => stored,
            put: async (next) => { stored = structuredClone(next); },
        },
        addresses: { list: async () => addresses },
        read: () => structuredClone(stored),
    };
}

async function seeded(addresses = []) {
    const vault = vaultStub(addresses);
    const chainRegistry = new ChainRegistry();
    await addCustomChain({ vault, chainRegistry, descriptor: DESCRIPTOR });
    await vault.settings.put({
        ...vault.read(),
        sdkEndpoints: { [DESCRIPTOR.id]: { explorer: 'http://127.0.0.1:19080' } },
        fees: { [DESCRIPTOR.id]: { strategy: 'fast' } },
    });
    return { vault, chainRegistry };
}

describe('replaceCustomChain', () => {
    it('leaves settings and the registry unchanged when validation refuses', async () => {
        const h = await seeded();
        const before = JSON.stringify(h.vault.read());
        await expect(replaceCustomChain({
            ...h, chainId: DESCRIPTOR.id, descriptor: { ...DESCRIPTOR, id: '' },
        })).rejects.toThrow(/can't be added/);
        expect(JSON.stringify(h.vault.read())).toBe(before);
        expect(h.chainRegistry.get(DESCRIPTOR.id)?.displayName).toBe(DESCRIPTOR.displayName);
    });

    it('leaves settings unchanged when the replacement id collides', async () => {
        const h = await seeded();
        const occupied = { ...DESCRIPTOR, id: 'occupied-regtest', coin: 'occupied', uriScheme: 'occupied' };
        h.chainRegistry.addCustom(occupied);
        const before = JSON.stringify(h.vault.read());
        await expect(replaceCustomChain({
            ...h, chainId: DESCRIPTOR.id, descriptor: { ...DESCRIPTOR, id: occupied.id },
        })).rejects.toThrow(/already registered/i);
        expect(JSON.stringify(h.vault.read())).toBe(before);
    });

    it('leaves settings unchanged while the network holds addresses', async () => {
        const h = await seeded([{ chain: DESCRIPTOR.coin, network: DESCRIPTOR.networkKind }]);
        const before = JSON.stringify(h.vault.read());
        await expect(replaceCustomChain({
            ...h, chainId: DESCRIPTOR.id, descriptor: { ...DESCRIPTOR, displayName: 'Edited' },
        })).rejects.toThrow(/still holds addresses/);
        expect(JSON.stringify(h.vault.read())).toBe(before);
    });

    it('rolls settings and the old registry entry back if registration fails', async () => {
        const h = await seeded();
        const before = JSON.stringify(h.vault.read());
        const add = h.chainRegistry.addCustom.bind(h.chainRegistry);
        h.chainRegistry.addCustom = (descriptor) => {
            if (descriptor.displayName === 'Edited') throw new Error('registration refused');
            return add(descriptor);
        };
        await expect(replaceCustomChain({
            ...h, chainId: DESCRIPTOR.id, descriptor: { ...DESCRIPTOR, displayName: 'Edited' },
        })).rejects.toThrow('registration refused');
        expect(JSON.stringify(h.vault.read())).toBe(before);
        expect(h.chainRegistry.get(DESCRIPTOR.id)?.displayName).toBe(DESCRIPTOR.displayName);
    });

    it('replaces once and clears endpoint and fee entries for both ids', async () => {
        const h = await seeded();
        const descriptor = { ...DESCRIPTOR, id: 'forkcoin-two-regtest', displayName: 'ForkCoin Two' };
        const result = await replaceCustomChain({ ...h, chainId: DESCRIPTOR.id, descriptor });
        expect(result).toEqual({ descriptor });
        expect(h.chainRegistry.has(DESCRIPTOR.id)).toBe(false);
        expect(h.chainRegistry.get(descriptor.id)?.displayName).toBe('ForkCoin Two');
        expect(h.vault.read().customChains).toEqual([descriptor]);
        expect(h.vault.read().sdkEndpoints).toEqual({});
        expect(h.vault.read().fees).toEqual({});
    });
});
