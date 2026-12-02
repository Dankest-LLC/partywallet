// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AssetMark } from '../../../../packages/core/src/ui/AssetMark.jsx';
import { partyProtocolBadgeUrl } from '../../../../packages/party/src/brand/protocolBadge.js';

afterEach(cleanup);

function overlaySource(chainId, tick) {
    const { container } = render(<AssetMark chainId={chainId} tick={tick} imageUrl="/token.png" />);
    return container.querySelector('[data-chain-overlay]')?.getAttribute('src');
}

describe('PartyWallet protocol token badges', () => {
    it.each([
        ['bitcoin-mainnet', 'counterparty-mainnet-icon-20.png'],
        ['bitcoin-testnet', 'counterparty-testnet-icon-20.png'],
        ['bitcoin-regtest', 'counterparty-regtest-icon-20.png'],
    ])('uses Counterparty on %s tokens', (chainId, filename) => {
        expect(overlaySource(chainId, 'XCP')).toContain(filename);
        cleanup();
        expect(overlaySource(chainId, 'RAREPEPE')).toContain(filename);
    });

    it.each([
        ['dogecoin-mainnet', 'dogeparty-mainnet-icon-20.png'],
        ['dogecoin-testnet', 'dogeparty-testnet-icon-20.png'],
        ['dogecoin-regtest', 'dogeparty-regtest-icon-20.png'],
    ])('uses Dogeparty on %s tokens', (chainId, filename) => {
        expect(overlaySource(chainId, 'XDP')).toContain(filename);
        cleanup();
        expect(overlaySource(chainId, 'PARTYDOGE')).toContain(filename);
    });

    it.each([
        ['bitcoin-mainnet', 'BTC', 'bitcoin-mainnet-icon-20.png'],
        ['bitcoin-testnet', 'BTC', 'bitcoin-testnet-icon-20.png'],
        ['bitcoin-regtest', 'BTC', 'bitcoin-regtest-icon-20.png'],
        ['dogecoin-mainnet', 'DOGE', 'dogecoin-mainnet-icon-20.png'],
        ['dogecoin-testnet', 'DOGE', 'dogecoin-testnet-icon-20.png'],
        ['dogecoin-regtest', 'DOGE', 'dogecoin-regtest-icon-20.png'],
    ])('keeps the chain icon for native %s', (chainId, tick, filename) => {
        const { container } = render(<AssetMark chainId={chainId} tick={tick} isNative />);

        expect(container.querySelector('[data-chain-overlay]')).toBeNull();
        expect(container.querySelector('img')?.getAttribute('src')).toContain(filename);
    });

    it('keeps the upstream chain badge for a token outside PartyWallet protocols', () => {
        expect(partyProtocolBadgeUrl('litecoin-mainnet')).toBeNull();
        expect(partyProtocolBadgeUrl('bitcoin-mainnet', true)).toBeNull();
        expect(overlaySource('litecoin-mainnet', 'LTC20')).toContain('litecoin-mainnet-icon-20.png');
    });
});
