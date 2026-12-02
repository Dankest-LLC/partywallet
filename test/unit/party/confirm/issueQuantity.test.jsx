// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmStandard } from '../../../../packages/core/src/shared/components/ConfirmStandard.jsx';
import {
    confirmHeadline,
    confirmStatus,
    decodedFacts,
} from '../../../../packages/core/src/shared/utils/confirmStandardModel.js';
import { createPartySendService } from '../../../../packages/party/src/sdk/partySend.js';
import { partyIssueActionParams } from '../../../../packages/party/src/wizard/issuance.js';
import { counterpartyDescriptor } from '../../../../packages/protocol-counterparty/src/descriptor.ts';
import { dogepartyDescriptor } from '../../../../packages/protocol-dogeparty/src/descriptor.ts';

vi.mock('../../../../packages/protocol-counterparty/src/decoder/index.ts', () => ({
    decodeCounterpartyTransaction: () => ({
        type: 'issuance',
        asset: 'PWFIXTURE',
        quantity: 5_000_000_000n,
        divisible: true,
        lock: false,
        description: '',
    }),
}));

vi.mock('../../../../packages/protocol-dogeparty/src/decoder/index.ts', () => ({
    decodeDogepartyTransaction: () => ({
        type: 'issuance',
        asset: 'PWFIXTURE',
        quantity: 5_000_000_000n,
        divisible: true,
        lock: false,
        description: '',
    }),
}));

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, '..', '..', '..', 'fixtures');
const counterpartyCompose = fixture('counterparty/compose/issuance.json').response;
const dogepartyCompose = fixture('dogeparty/create-issuance.json').response;
const previous = fixture('dogeparty/getrawtransaction-order.json').response;
const PUBLIC_KEY = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';

function fixture(path) {
    return JSON.parse(readFileSync(join(fixtures, path), 'utf8'));
}

function json(body) {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
    });
}

function counterpartyService() {
    return createPartySendService({
        config: {
            protocol: 'counterparty',
            network: 'testnet4',
            networkKind: 'testnet',
            nativeAsset: 'BTC',
            protocolAsset: 'XCP',
            descriptor: counterpartyDescriptor,
            defaultServers: ['http://127.0.0.1:1'],
        },
        query: {},
        fetch: async (input) => {
            const url = new URL(String(input));
            return json(url.pathname.includes('/v2/bitcoin/transactions/')
                ? previous
                : counterpartyCompose);
        },
    });
}

function dogepartyService() {
    return createPartySendService({
        config: {
            protocol: 'dogeparty',
            network: 'testnet',
            networkKind: 'testnet',
            nativeAsset: 'DOGE',
            protocolAsset: 'XDP',
            descriptor: dogepartyDescriptor,
            defaultServers: ['https://dogeparty.example/rpc'],
            explorer: 'https://dogeparty.example',
        },
        query: {},
        fetch: async (_input, init) => {
            const body = JSON.parse(String(init?.body));
            return json(body.method === 'getrawtransaction' ? previous : dogepartyCompose);
        },
    });
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe.each([
    ['Counterparty', counterpartyService, 'mq8YPv2QRKmak7WqKjZZWcN9yL5oxetmQW', 'bitcoin-testnet4'],
    ['Dogeparty', dogepartyService, 'nYNyv6Nqr6iegdFkqiv92wXsrS2pwdcVDi', 'dogecoin-testnet'],
])('%s issue confirmation quantity', (_protocol, serviceFactory, sourceAddress, chainId) => {
    it('shows the divisible quantity entered in the issue wizard', async () => {
        const actionData = {
            action: 'ISSUE',
            params: partyIssueActionParams({
                tick: 'PWFIXTURE',
                quantity: '50',
                divisible: true,
                chainId,
            }),
        };
        const service = serviceFactory();
        const composed = await service.composeAction('issuance', {
            actionData,
            sourceAddress,
            publicKey: PUBLIC_KEY,
        });
        const decoded = service.decoder.decodeActionStringFromPsbt(composed.psbt);
        const described = service.decoder.describe(service.decoder.parse(decoded.actionString));
        const head = confirmHeadline({
            actionName: actionData.action,
            decoded: described,
            sourceAddress,
            chainName: _protocol,
        });
        const facts = decodedFacts({
            decoded: described,
            sentence: head.sentence,
            name: head.name,
            address: head.address,
            kind: head.kind,
        });

        render(
            <ConfirmStandard
                status={confirmStatus({ report: null })}
                sentence={head.sentence}
                address={head.address}
                facts={facts}
                chainName={_protocol}
            />,
        );

        expect(facts).toContainEqual(expect.objectContaining({ label: 'Quantity', value: '50' }));
        expect(screen.getByText('50', { selector: 'bdi' })).toBeInTheDocument();
        expect(screen.queryByText('5000000000')).toBeNull();
    });
});
