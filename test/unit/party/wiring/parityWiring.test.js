// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// @vitest-environment node

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { registry as registryLib } from '@xchain-wallet/core';

import { buildActionEntries } from '../../../../packages/core/src/shared/actionEntries.js';
import {
    ROUTE_REGISTRY,
    routeAvailableOnChain,
} from '../../../../packages/core/src/shared/routeRegistry.js';
import { walletMenuRowVisible } from '../../../../packages/core/src/shared/walletMenu.js';
import { orderExpirationLimit } from '../../../../packages/core/src/shared/components/expirationChoice.jsx';
import { deepLinkRoute } from '../../../../packages/desktop/renderer/deepLinkRoute.js';
import { partyOrderExpirationForChain } from '../../../../packages/party/src/fields/protocolFields.js';

const registry = registryLib.defaultRegistry();
const BTC_ADDRESS = '1Donatet2LrNpuWByAnH8gc9Wh9zSzZuLC';

describe('FreeWallet parity wiring', () => {
    it('registers both fork forms and keeps their web imports lazy', () => {
        expect(ROUTE_REGISTRY['reset-supply']).toMatchObject({ component: 'ResetSupplyForm' });
        expect(ROUTE_REGISTRY['fair-mint']).toMatchObject({ component: 'FairMintForm' });

        const appSource = readFileSync(
            new URL('../../../../packages/web/src/App.jsx', import.meta.url),
            'utf8',
        );
        expect(appSource).toContain("import('../../party/src/forms/ResetSupplyForm.jsx')");
        expect(appSource).toContain('module.loadResetSupplyForm()');
        expect(appSource).toContain("import('../../party/src/forms/FairMintForm.jsx')");
        expect(appSource).toContain('module.loadFairMintForm()');
    });

    it('shows issue and reset on both protocols and fair mint only when its handler is armed', () => {
        const handler = () => {};
        const baseHandlers = {
            onIssue: handler,
            onResetSupply: handler,
        };
        expect(buildActionEntries(baseHandlers).map((entry) => entry.id)).toEqual([
            'issue',
            'reset-supply',
        ]);
        expect(buildActionEntries({ ...baseHandlers, onFairMint: handler }).map((entry) => entry.id))
            .toEqual(['issue', 'reset-supply', 'fair-mint']);
        expect(buildActionEntries(
            { ...baseHandlers, onFairMint: handler },
            { chainId: 'dogecoin-mainnet' },
        ).map((entry) => entry.id)).toEqual(['issue', 'reset-supply']);
        expect(buildActionEntries(
            { ...baseHandlers, onFairMint: handler },
            { chainId: 'bitcoin-mainnet' },
        ).map((entry) => entry.id)).toEqual(['issue', 'reset-supply', 'fair-mint']);
    });

    it('marks the fair mint route unavailable on Dogeparty', () => {
        expect(routeAvailableOnChain('fair-mint', 'dogecoin-mainnet')).toBe(false);
        expect(routeAvailableOnChain('fair-mint', 'bitcoin-mainnet')).toBe(true);
        expect(walletMenuRowVisible(
            { id: 'fair-mint' },
            { chainId: 'dogecoin-mainnet' },
        )).toBe(false);
        expect(walletMenuRowVisible(
            { id: 'fair-mint' },
            { chainId: 'bitcoin-mainnet' },
        )).toBe(true);
    });

    it('uses protocol-accurate menu descriptions for audited actions', () => {
        const handler = () => {};
        const entries = buildActionEntries({
            onSweep: handler,
            onLock: handler,
            onBroadcast: handler,
            onCreateDispenser: handler,
            onCreateOrder: handler,
            onMyOrders: handler,
        });
        const descriptions = Object.fromEntries(entries.map((entry) => [
            entry.id,
            entry.description,
        ]));
        expect(descriptions).toMatchObject({
            sweep: 'Move every token balance and ownership from one address to a destination.',
            lock: 'Permanently lock a token supply and, on Counterparty, its description.',
            broadcast: 'Publish a message or price feed update on-chain.',
            dispenser: 'Sell your token for the network coin at a fixed or oracle price.',
            'create-order': 'Place an order to trade at the price and expiry you set, token for token or token for coin.',
            'my-orders': 'View and cancel your open orders across every pair.',
        });
    });

    it('maps FreeWallet links to their route and prefill data', () => {
        expect(deepLinkRoute(
            `counterparty:${BTC_ADDRESS}?amount=1.25&asset=XCP&memo=hello`,
            registry,
        )).toEqual({
            view: 'send',
            sendPrefill: {
                address: BTC_ADDRESS,
                amount: '1.25',
                tick: 'XCP',
                chainId: 'bitcoin-mainnet',
                memo: 'hello',
                requestMessage: undefined,
            },
        });
        expect(deepLinkRoute(
            'counterparty:?action=sign&message=challenge&callback=https%3A%2F%2Fexample.com%2Fdone',
            registry,
        )).toEqual({
            view: 'sign-message',
            signMessagePrefill: {
                message: 'challenge',
                address: undefined,
                icon: undefined,
                chainFamily: 'bitcoin',
            },
            callbackConfirmation: {
                url: 'https://example.com/done',
                method: 'POST',
                required: true,
            },
        });
        expect(deepLinkRoute(
            'counterparty:?action=broadcast&message=hello',
            registry,
        )).toEqual({ view: 'broadcast', broadcastPrefill: { message: 'hello' } });
        expect(deepLinkRoute(
            'counterparty:?action=signtx&tx=70736274ff00',
            registry,
        )).toEqual({ view: 'sign-psbt', psbtPrefill: '70736274ff00' });
    });

    it('uses the C3 order expiration export at the shared adapter', () => {
        for (const chainId of ['bitcoin-mainnet', 'dogecoin-mainnet']) {
            const limit = partyOrderExpirationForChain(chainId);
            expect(orderExpirationLimit(chainId)).toEqual({
                defaultBlocks: limit.defaultBlocks,
                maxBlocks: limit.capBlocks,
                blockSeconds: limit.blockSeconds,
            });
        }
    });
});
