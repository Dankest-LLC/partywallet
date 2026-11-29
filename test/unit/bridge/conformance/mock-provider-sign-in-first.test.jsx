// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { MockXChainProvider } from '../../../../packages/test-dapp/src/mock-provider.ts';

describe('mock provider sign-in-first conformance', () => {
    it('signs in before connect and grants the signed account scope', async () => {
        const signed = {
            id: 'addr-0', accountId: 'acct-0', chain: 'bitcoin', network: 'regtest',
            addressType: 'p2wpkh', address: 'signed-address', label: 'Signed',
        };
        const accountPeer = {
            id: 'addr-1', accountId: 'acct-0', chain: 'bitcoin', network: 'regtest',
            addressType: 'p2wpkh', address: 'account-peer', label: 'Account peer',
        };
        const outsideAccount = {
            id: 'addr-2', accountId: 'acct-1', chain: 'bitcoin', network: 'regtest',
            addressType: 'p2wpkh', address: 'outside-account', label: 'Outside account',
        };
        const provider = new MockXChainProvider({
            accounts: [{ id: 'acct-0', name: 'Signed' }, { id: 'acct-1', name: 'Unsigned' }],
            addresses: { 'bitcoin-regtest': [signed, accountPeer, outsideAccount] },
        });
        const result = await provider.signIn({ appId: 'sign-in-first' });

        expect(result).toMatchObject({
            ok: true,
            chainId: 'bitcoin-regtest',
            address: 'signed-address',
            addresses: [{ chainId: 'bitcoin-regtest', address: 'signed-address' }],
        });
        await expect(provider.getAccounts()).resolves.toEqual([{ id: 'acct-0', name: 'Signed' }]);
        await expect(provider.getAddresses('bitcoin-regtest'))
            .resolves.toEqual([signed, accountPeer]);
        await expect(provider.getBalances('bitcoin-regtest', 'account-peer')).resolves.toEqual([]);
        await expect(provider.getBalances('bitcoin-regtest', 'outside-account'))
            .rejects.toMatchObject({ code: 'ADDRESS_NOT_AUTHORIZED' });
        await expect(provider.getActiveChains()).resolves.toEqual(['bitcoin-regtest']);
    });

    it('keeps disconnected refusal priorities other than connection state', async () => {
        await expect(new MockXChainProvider({ blockedSite: true }).signIn({ appId: 'app' }))
            .resolves.toEqual({ ok: false, error: 'BLOCKED_BY_USER' });
        await expect(new MockXChainProvider({ throttle: { retryAfterMs: 10 } })
            .signIn({ appId: 'app' }))
            .resolves.toEqual({ ok: false, error: 'THROTTLED', retryAfterMs: 10 });
        await expect(new MockXChainProvider({ rejectAll: true }).signIn({ appId: 'app' }))
            .resolves.toEqual({ ok: false, error: 'USER_REJECTED' });
    });
});
