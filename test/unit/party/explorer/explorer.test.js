// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import { partyExplorerUrl } from '../../../../packages/party/src/explorer.js';
import {
    explorerChainUrl,
    explorerPageUrl,
} from '../../../../packages/core/src/shared/utils/explorerLinks.js';
import { transactionReceiptText } from '../../../../packages/core/src/shared/utils/transactionReceipt.js';

describe('PartyWallet protocol explorer URLs', () => {
    it.each([
        ['bitcoin-mainnet', 'transaction', 'abc', 'https://cp20.tokenscan.io/tx/abc'],
        ['bitcoin-mainnet', 'address', 'bc1q party', 'https://cp20.tokenscan.io/address/bc1q%20party'],
        ['bitcoin-mainnet', 'asset', 'XCP.CAT', 'https://cp20.tokenscan.io/asset/XCP.CAT'],
        ['dogecoin-mainnet', 'transaction', 'def', 'https://dogeparty.tokenscan.io/tx/def'],
        ['dogecoin-mainnet', 'address', 'D party', 'https://dogeparty.tokenscan.io/address/D%20party'],
        ['dogecoin-mainnet', 'asset', 'XDP.CAT', 'https://dogeparty.tokenscan.io/asset/XDP.CAT'],
        ['bitcoin-testnet', 'transaction', 'test-btc', 'https://cp20-testnet.tokenscan.io/tx/test-btc'],
        ['dogecoin-testnet', 'transaction', 'test-doge', 'https://dogeparty-testnet.tokenscan.io/tx/test-doge'],
    ])('builds %s %s pages from the protocol descriptor', (chainId, kind, value, expected) => {
        expect(partyExplorerUrl({ chainId, kind, value })).toBe(expected);
    });

    it.each(['bitcoin-regtest', 'dogecoin-regtest'])(
        'returns no protocol page for undeclared %s explorers',
        (chainId) => {
            expect(partyExplorerUrl({ chainId, kind: 'transaction', value: 'abc' })).toBeNull();
        },
    );

    it('maps the upstream token kind to the Tokenscan asset path', () => {
        expect(explorerPageUrl({
            chainId: 'bitcoin-mainnet',
            kind: 'token',
            value: 'PEPECASH',
        })).toBe('https://cp20.tokenscan.io/asset/PEPECASH');
    });
});

describe('PartyWallet native explorer URLs', () => {
    it.each([
        ['bitcoin-mainnet', 'abc', 'https://mempool.space/tx/abc'],
        ['dogecoin-mainnet', 'def', 'https://blockchair.com/dogecoin/transaction/def'],
    ])('builds the %s native transaction page', (chainId, value, expected) => {
        expect(partyExplorerUrl({
            chainId,
            kind: 'transaction',
            value,
            protocolData: false,
        })).toBe(expected);
    });

    it.each(['bitcoin-testnet', 'bitcoin-regtest', 'dogecoin-testnet', 'dogecoin-regtest'])(
        'returns no native transaction page for %s',
        (chainId) => {
            expect(partyExplorerUrl({
                chainId,
                kind: 'transaction',
                value: 'abc',
                protocolData: false,
            })).toBeNull();
        },
    );

    it.each([
        ['bitcoin-mainnet', 'https://mempool.space'],
        ['dogecoin-mainnet', 'https://blockchair.com/dogecoin'],
        ['bitcoin-regtest', null],
        ['dogecoin-regtest', null],
    ])('builds the %s native chain page', (chainId, expected) => {
        expect(explorerChainUrl({ chainId })).toBe(expected);
    });

    it.each([
        partyExplorerUrl({ chainId: 'bitcoin-mainnet', kind: 'transaction', value: 'abc' }),
        partyExplorerUrl({ chainId: 'dogecoin-mainnet', kind: 'transaction', value: 'def' }),
        explorerChainUrl({ chainId: 'bitcoin-mainnet' }),
        explorerChainUrl({ chainId: 'dogecoin-mainnet' }),
    ])('never returns an XChain host: %s', (url) => {
        expect(new URL(url).hostname).not.toMatch(/(?:^|\.)xchain\.io$/);
    });

    it('uses native explorers only for receipts without protocol data', () => {
        expect(transactionReceiptText({
            chainId: 'bitcoin-mainnet',
            txHash: 'native-btc',
            raw: {},
        })).toContain('Explorer: https://mempool.space/tx/native-btc');
        expect(transactionReceiptText({
            chainId: 'dogecoin-mainnet',
            txHash: 'native-doge',
            raw: {},
        })).toContain('Explorer: https://blockchair.com/dogecoin/transaction/native-doge');
    });

    it('uses Tokenscan for receipts carrying protocol data', () => {
        expect(transactionReceiptText({
            chainId: 'bitcoin-mainnet',
            txHash: 'counterparty',
            raw: { party_protocol: 'counterparty' },
        })).toContain('Explorer: https://cp20.tokenscan.io/tx/counterparty');
    });
});

