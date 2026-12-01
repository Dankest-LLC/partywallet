// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

function icon(label, from, to) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${from}"/><stop offset="100%" stop-color="${to}"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/><text x="100" y="118" font-family="system-ui,sans-serif" font-size="38" font-weight="800" fill="#fff" text-anchor="middle">${label}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const PARTY_DEMO_TOKEN_ICONS = Object.freeze({
    XCP: icon('XCP', '#E7473C', '#7F1D1D'),
    PEPECASH: icon('PEPE', '#22C55E', '#854D0E'),
    RAREPEPE: icon('RARE', '#15803D', '#A16207'),
    RUSTBITS: icon('RUST', '#B45309', '#44403C'),
    KEK: icon('KEK', '#65A30D', '#166534'),
    XDP: icon('XDP', '#EAB308', '#92400E'),
    DOGEPEPE: icon('DPEPE', '#84CC16', '#A16207'),
    DOGECARD: icon('CARD', '#FACC15', '#7C2D12'),
});

const BALANCES_BY_CHAIN = Object.freeze({
    'bitcoin-mainnet': {
        native: {
            tick: 'BTC', divisibility: 8, quantity: '12345678', fiatRate: 95_000,
        },
        tokens: [
            {
                tick: 'XCP', displayName: 'Counterparty', divisibility: 8,
                quantity: '10000000000', fiatRate: 35, imageUrl: PARTY_DEMO_TOKEN_ICONS.XCP,
            },
            {
                tick: 'PEPECASH', displayName: 'PepeCash', divisibility: 8,
                quantity: '250000000000', imageUrl: PARTY_DEMO_TOKEN_ICONS.PEPECASH,
            },
            {
                tick: 'RUSTBITS', displayName: 'RustBits', divisibility: 8,
                quantity: '7500000000', imageUrl: PARTY_DEMO_TOKEN_ICONS.RUSTBITS,
            },
            {
                tick: 'RAREPEPE', displayName: 'Rare Pepe', divisibility: 0,
                quantity: '1', totalSupply: '300', maxSupply: '300', locked: true,
                locks: { max_supply: true }, imageUrl: PARTY_DEMO_TOKEN_ICONS.RAREPEPE,
            },
            {
                tick: 'A95428956661682177', displayName: 'PEPECASH.KEK',
                longname: 'PEPECASH.KEK', divisibility: 8, quantity: '300000000',
                imageUrl: PARTY_DEMO_TOKEN_ICONS.KEK,
            },
        ],
    },
    'dogecoin-mainnet': {
        native: {
            tick: 'DOGE', divisibility: 8, quantity: '1250000000000', fiatRate: 0.18,
        },
        tokens: [
            {
                tick: 'XDP', displayName: 'Dogeparty', divisibility: 8,
                quantity: '25000000000', imageUrl: PARTY_DEMO_TOKEN_ICONS.XDP,
            },
            {
                tick: 'DOGEPEPE', displayName: 'Doge Pepe', divisibility: 8,
                quantity: '420000000000', imageUrl: PARTY_DEMO_TOKEN_ICONS.DOGEPEPE,
            },
            {
                tick: 'DOGECARD', displayName: 'Doge Party Card', divisibility: 8,
                quantity: '100000000', imageUrl: PARTY_DEMO_TOKEN_ICONS.DOGECARD,
            },
        ],
    },
});

const HISTORY_CONFIG = Object.freeze({
    'bitcoin-mainnet': {
        nativeTick: 'BTC', protocolTick: 'XCP', issuedTick: 'PARTYDEMO',
        collectibleTick: 'RAREPEPE', block: 962_100,
        peer: 'bc1qpartydemopeer00000000000000000000000001',
        faucet: 'demo-faucet-1xchainpubdemoxchain', pendingAmount: '0.12345678',
        dispenser: 'bc1qpartydemodispenser0000000000000000001',
    },
    'dogecoin-mainnet': {
        nativeTick: 'DOGE', protocolTick: 'XDP', issuedTick: 'WOWPARTY',
        collectibleTick: 'DOGECARD', block: 6_334_300,
        peer: 'DPartyDemoPeer1111111111111111111111',
        faucet: 'demo-faucet-1xchainpubdemoxchain', pendingAmount: '12500',
        dispenser: 'DPartyDemoDispenser11111111111111111',
    },
});

function historyRow(config, chainId, offset, ageSec, action, fields) {
    const actionIndex = config.block * 10 + offset;
    return {
        action_index: actionIndex,
        tx_hash: `party-demo-${chainId}-${offset}`,
        txHash: `party-demo-${chainId}-${offset}`,
        block_index: config.block + offset,
        blockIndex: config.block + offset,
        ageSec,
        action,
        ...fields,
        params: { ...fields },
    };
}

/** Build protocol-shaped Counterparty and Dogeparty demo history rows. */
export function synthesizePartyDemoHistory(chainId, address, opts = {}) {
    if (typeof address !== 'string' || !address) return [];
    const config = HISTORY_CONFIG[chainId];
    if (!config) return [];
    const now = typeof opts.now === 'number' ? opts.now : Date.now();
    const rows = [
        historyRow(config, chainId, 1, 180, 'SEND', {
            source: config.faucet, destination: address, tick: config.nativeTick,
            amount: config.pendingAmount, quantity: config.pendingAmount,
            memo: 'Welcome to the PartyWallet demo',
        }),
        historyRow(config, chainId, 2, 3_600, 'SEND', {
            source: address, destination: config.peer, tick: config.protocolTick,
            amount: '5', quantity: '5', memo: 'Thanks for the trade',
        }),
        historyRow(config, chainId, 3, 43_200, 'ISSUE', {
            source: address, tick: config.issuedTick, amount: '1000', quantity: '1000',
            divisible: true, description: 'A sample protocol asset issued in demo mode.',
        }),
        historyRow(config, chainId, 4, 21_600, 'ORDER', {
            source: address, tick: config.protocolTick,
            give_asset: config.protocolTick, give_quantity: '10',
            get_asset: config.nativeTick, get_quantity: chainId.startsWith('bitcoin-') ? '0.001' : '250',
            status: 'filled',
        }),
        historyRow(config, chainId, 5, 7_200, 'DISPENSER', {
            source: address, address: config.dispenser, tick: config.collectibleTick,
            give_tick: config.collectibleTick, give_amount: '1',
            get_coin: config.nativeTick, get_amount: chainId.startsWith('bitcoin-') ? '0.005' : '1000',
            escrow_quantity: '5', status: 'open',
        }),
    ];
    return rows.map(({ ageSec, ...row }) => ({
        ...row,
        timestamp: Math.floor(now / 1000) - ageSec,
    }));
}

const DISPENSERS_BY_CHAIN = Object.freeze({
    'bitcoin-mainnet': [{
        action_index: '9621051', tx_hash: 'party-demo-disp-btc-1', block_index: 962_105,
        status: 'open', give_tick: 'RAREPEPE', give_amount: '1', get_coin: 'BTC',
        get_tick: '', get_amount: '0.005', escrow_remaining: '5', dispense_count: 2,
        imageUrl: PARTY_DEMO_TOKEN_ICONS.RAREPEPE,
    }],
    'dogecoin-mainnet': [{
        action_index: '6334301', tx_hash: 'party-demo-disp-doge-1', block_index: 6_334_301,
        status: 'open', give_tick: 'DOGEPEPE', give_amount: '100', get_coin: 'DOGE',
        get_tick: '', get_amount: '50', escrow_remaining: '900', dispense_count: 4,
        imageUrl: PARTY_DEMO_TOKEN_ICONS.DOGEPEPE,
    }],
});

const ORDERS_BY_CHAIN = Object.freeze({
    'bitcoin-mainnet': [{
        action_index: '9621060', tx_hash: 'party-demo-order-btc-1', block_index: 962_106,
        give_tick: 'PEPECASH', give_coin: '', give_amount: '500',
        get_tick: 'XCP', get_coin: '', get_amount: '5', giveRemaining: '500',
        ageSec: 7_200, expiresInSec: 259_200,
    }],
    'dogecoin-mainnet': [{
        action_index: '6334310', tx_hash: 'party-demo-order-doge-1', block_index: 6_334_310,
        give_tick: 'DOGEPEPE', give_coin: '', give_amount: '250',
        get_tick: 'XDP', get_coin: '', get_amount: '10', giveRemaining: '250',
        ageSec: 3_600, expiresInSec: 172_800,
    }],
});

function partyDispensers(chainId, sourceAddress) {
    return (DISPENSERS_BY_CHAIN[chainId] || []).map((row) => ({
        ...row, source: sourceAddress,
    }));
}

function partyOrders(chainId, sourceAddress, now = Date.now()) {
    const nowSec = Math.floor(now / 1000);
    return (ORDERS_BY_CHAIN[chainId] || []).map(({
        ageSec, expiresInSec, giveRemaining, ...row
    }) => ({
        ...row,
        source: sourceAddress,
        status: 'valid',
        timestamp: nowSec - ageSec,
        expiration: nowSec + expiresInSec,
        state: { status: 'open', give_remaining: giveRemaining, expiration: nowSec + expiresInSec },
    }));
}

/** Restrict visible demo position reads to PartyWallet protocols. */
export function applyPartyDemoMessaging(messaging) {
    const rows = (data) => Promise.resolve({ data });
    const none = () => rows([]);
    return {
        ...messaging,
        getEscrowedTokens: async () => ({ rows: [], partial: false }),
        getDispensersForSource: ({ chainId, address } = {}) => rows(partyDispensers(chainId, address)),
        getDispensersForToken: ({ chainId, token, tick } = {}) => {
            const selected = String(token || tick || '').toUpperCase();
            return rows(partyDispensers(chainId, '').filter((row) => (
                !selected
                || String(row.give_tick).toUpperCase() === selected
                || String(row.get_tick || row.get_coin).toUpperCase() === selected
            )));
        },
        getOrdersForAddress: ({ chainId, address } = {}) => rows(partyOrders(chainId, address)),
        getSwapsForAddress: none,
        getStakesForAddress: none,
        getDelegationsForAddress: none,
        getRewardsForAddress: none,
        getContractStakesForAddress: none,
        getContractUnstakesForAddress: none,
    };
}

export const PARTY_DEMO_DATA = Object.freeze({
    enabled: true,
    balancesByChain: BALANCES_BY_CHAIN,
    tokenIcons: PARTY_DEMO_TOKEN_ICONS,
});
