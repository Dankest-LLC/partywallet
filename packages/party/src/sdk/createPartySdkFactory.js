// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import {
    createCounterpartyQueryClient,
} from '../../../protocol-counterparty/src/query.ts';
import { counterpartyDescriptor } from '../../../protocol-counterparty/src/descriptor.ts';
import {
    createDogepartyQueryClient,
} from '../../../protocol-dogeparty/src/query.ts';
import { dogepartyDescriptor } from '../../../protocol-dogeparty/src/descriptor.ts';
import {
    customPartyBroadcastServerFromOptions,
    customPartyServerFromOptions,
    validatePartyServerUrl,
} from './serverSettings.js';
import { createPartySendService } from './partySend.js';
import { createPartyHistoryMethods } from './history.js';
import { createPartyMarketMethods } from './markets.js';

const LOCAL_WALLET_METHODS = Object.freeze([
    'deriveAddress',
    'importWIF',
    'signPsbt',
    'decomposePsbt',
    'txidOf',
    'validateAddress',
    'getBitcoinNetwork',
]);

const LOCAL_AUTH_METHODS = Object.freeze([
    'signMessage',
    'verifyMessage',
    'generateChallenge',
]);

const CHAIN_CONFIG = Object.freeze({
    'bitcoin-mainnet': Object.freeze({
        protocol: 'counterparty', network: 'mainnet', networkKind: 'mainnet', coin: 'BTC',
        nativeAsset: 'BTC', protocolAsset: 'XCP', descriptor: counterpartyDescriptor,
        defaultServers: counterpartyDescriptor.networks.mainnet.defaultServers,
        explorer: counterpartyDescriptor.networks.mainnet.explorer,
    }),
    'bitcoin-testnet': Object.freeze({
        protocol: 'counterparty', network: 'testnet4', networkKind: 'testnet', coin: 'BTC',
        nativeAsset: 'BTC', protocolAsset: 'XCP', descriptor: counterpartyDescriptor,
        defaultServers: counterpartyDescriptor.networks.testnet4.defaultServers,
        explorer: counterpartyDescriptor.networks.testnet4.explorer,
    }),
    'bitcoin-regtest': Object.freeze({
        protocol: 'counterparty', network: 'testnet4', networkKind: 'regtest', coin: 'BTC',
        nativeAsset: 'BTC', protocolAsset: 'XCP', descriptor: counterpartyDescriptor,
        defaultServers: ['http://127.0.0.1:24000'],
        explorer: null,
    }),
    'dogecoin-mainnet': Object.freeze({
        protocol: 'dogeparty', network: 'mainnet', networkKind: 'mainnet', coin: 'DOGE',
        nativeAsset: 'DOGE', protocolAsset: 'XDP', descriptor: dogepartyDescriptor,
        defaultServers: dogepartyDescriptor.networks.mainnet.defaultServers,
        explorer: dogepartyDescriptor.networks.mainnet.explorer,
    }),
    'dogecoin-testnet': Object.freeze({
        protocol: 'dogeparty', network: 'testnet', networkKind: 'testnet', coin: 'DOGE',
        nativeAsset: 'DOGE', protocolAsset: 'XDP', descriptor: dogepartyDescriptor,
        defaultServers: dogepartyDescriptor.networks.testnet.defaultServers,
        explorer: dogepartyDescriptor.networks.testnet.explorer,
    }),
    'dogecoin-regtest': Object.freeze({
        protocol: 'dogeparty', network: 'testnet', networkKind: 'regtest', coin: 'DOGE',
        nativeAsset: 'DOGE', protocolAsset: 'XDP', descriptor: dogepartyDescriptor,
        defaultServers: ['http://127.0.0.1:24005/rpc/'],
        explorer: null,
        regtestCoreUrl: 'http://127.0.0.1:28335',
    }),
});

export class PartyUnsupportedError extends Error {
    constructor(method, network) {
        super(`PartyWallet does not support ${method} on ${network || 'this network'}`);
        this.name = 'PartyUnsupportedError';
        this.code = 'PARTY_UNSUPPORTED';
        this.method = method;
        this.network = network || null;
    }
}

function refuse(method, network) {
    return async function partyUnsupportedMethod() {
        throw new PartyUnsupportedError(method, network);
    };
}

function batchUnsupported() {
    const error = new Error('PartyWallet protocol clients do not support balance batches');
    error.code = 'EXPLORER_BATCH_UNSUPPORTED';
    throw error;
}

function localSurface(source, names, label, network) {
    const local = {};
    for (const name of names) {
        if (typeof source?.[name] === 'function') local[name] = source[name].bind(source);
        else local[name] = refuse(`${label}.${name}`, network);
    }
    return new Proxy(local, {
        get(target, property, receiver) {
            if (typeof property === 'symbol' || property === 'then') {
                return Reflect.get(target, property, receiver);
            }
            if (Reflect.has(target, property)) return Reflect.get(target, property, receiver);
            return undefined;
        },
        has(target, property) {
            return Reflect.has(target, property);
        },
    });
}

function rowsOf(response) {
    if (Array.isArray(response)) return response;
    if (Array.isArray(response?.result)) return response.result;
    if (Array.isArray(response?.data)) return response.data;
    return [];
}

function decimalFromAtomic(value, decimals) {
    const text = String(value ?? '').trim();
    if (!/^\d+$/.test(text)) return null;
    if (decimals === 0) return BigInt(text).toString();
    const padded = text.padStart(decimals + 1, '0');
    const whole = padded.slice(0, -decimals);
    const fraction = padded.slice(-decimals).replace(/0+$/, '');
    return fraction ? `${whole}.${fraction}` : whole;
}

function decimalFromSignedAtomic(value, decimals = 8) {
    const text = String(value ?? '').trim();
    const match = /^(-?)(\d+)$/.exec(text);
    if (!match) return null;
    const decimal = decimalFromAtomic(match[2], decimals);
    return decimal === null ? null : `${match[1]}${decimal}`;
}

function counterpartyDecimals(row) {
    if (typeof row?.asset_info?.divisible === 'boolean') return row.asset_info.divisible ? 8 : 0;
    if (typeof row?.divisible === 'boolean') return row.divisible ? 8 : 0;
    if (typeof row?.quantity_normalized === 'string') {
        return row.quantity_normalized.includes('.') ? 8 : 0;
    }
    return row?.asset === 'XCP' ? 8 : 0;
}

function counterpartyBalanceRows(response) {
    return rowsOf(response).flatMap((row) => {
        if (!row || typeof row.asset !== 'string' || !/^\d+$/.test(String(row.quantity ?? ''))) return [];
        const decimals = counterpartyDecimals(row);
        const amount = typeof row.quantity_normalized === 'string'
            ? row.quantity_normalized
            : decimalFromAtomic(row.quantity, decimals);
        if (amount === null) return [];
        return [{
            tick: row.asset,
            amount,
            decimals,
            displayName: row.asset_info?.asset_longname || row.asset_longname || row.asset,
            imageUrl: null,
        }];
    });
}

function dogepartyBalanceRows(response) {
    return rowsOf(response?.tokens).flatMap((row) => {
        if (!row || typeof row.asset !== 'string') return [];
        const amount = String(row.quantity ?? '').trim();
        if (!/^\d+(?:\.\d+)?$/.test(amount)) return [];
        const decimals = typeof row.divisible === 'boolean'
            ? (row.divisible ? 8 : 0)
            : (amount.includes('.') ? 8 : 0);
        return [{
            tick: row.asset,
            amount,
            decimals,
            displayName: row.asset_longname || row.asset,
            imageUrl: null,
        }];
    });
}

function balanceEnvelope(data, response) {
    const total = Number(response?.total ?? response?.result_count ?? data.length);
    return { data, total: Number.isSafeInteger(total) && total >= data.length ? total : data.length };
}

function nativeAddress(confirmed, pending, address) {
    return {
        address,
        balances: {
            confirmed,
            pending,
        },
    };
}

function requiredRows(response, label) {
    if (Array.isArray(response)) return response;
    if (Array.isArray(response?.result)) return response.result;
    if (Array.isArray(response?.data)) return response.data;
    throw new Error(`${label} returned no balance rows`);
}

function tokenInfoRow(tick, raw) {
    if (!raw || typeof raw !== 'object') return raw;
    const divisible = raw.divisible === true || raw.divisible === 1;
    const supply = raw.supply && typeof raw.supply === 'object' ? raw.supply : {};
    const currentSupply = supply.current
        ?? raw.supply_normalized
        ?? (raw.supply && typeof raw.supply !== 'object' ? raw.supply : null)
        ?? raw.quantity
        ?? null;
    const mintLocked = raw.locks?.mint === true
        || raw.locks?.mint === 1
        || raw.locked === true
        || raw.locked === 1;
    return {
        ...raw,
        info: {
            ...(raw.info && typeof raw.info === 'object' ? raw.info : {}),
            tick: raw.asset || tick,
            description: raw.description ?? raw.info?.description ?? null,
            owner: raw.issuer ?? raw.owner ?? raw.info?.owner ?? null,
        },
        supply: {
            ...supply,
            current: currentSupply,
            max: mintLocked ? currentSupply : null,
        },
        locks: {
            ...(raw.locks && typeof raw.locks === 'object' ? raw.locks : {}),
            mint: mintLocked,
        },
        divisibility: divisible ? 8 : 0,
    };
}

function createProtocolClient(config, timeout, customServer) {
    const options = Number.isInteger(timeout) && timeout > 0 ? { timeoutMs: timeout } : {};
    if (config.protocol === 'counterparty') {
        return createCounterpartyQueryClient({
            servers: customServer ? [customServer] : config.defaultServers,
            explorers: customServer || !config.explorer ? [] : [config.explorer],
            ...options,
        });
    }
    return createDogepartyQueryClient({
        network: config.network,
        nodeUrls: customServer ? [customServer] : config.defaultServers,
        // Read custom-server token balances through JSON-RPC, never Tokenscan.
        explorerUrls: customServer || !config.explorer ? [] : [config.explorer],
        nativeBalanceSources: config.network === 'mainnet'
            ? dogepartyDescriptor.nativeBalanceSources
            : [],
        ...options,
    });
}

function protocolServerFromOptions(network, options, config) {
    const configured = customPartyServerFromOptions(network, options);
    if (configured || config.networkKind !== 'regtest') return configured;
    const candidate = String(options.explorerUrl ?? '').trim();
    if (!candidate || candidate === 'http://localhost:18080'
        || !validatePartyServerUrl(candidate)) return null;
    return candidate.replace(/\/+$/, '');
}

function createPartySdk(XChainSDKClass, options, config) {
    const network = options.network;
    const localSdk = new XChainSDKClass(options);
    const customServer = protocolServerFromOptions(network, options, config);
    const broadcastServer = customPartyBroadcastServerFromOptions(network, options)
        ?? config.regtestCoreUrl
        ?? null;
    const query = createProtocolClient(config, options.timeout, customServer);
    const history = createPartyHistoryMethods(query, config.protocol);
    const markets = createPartyMarketMethods(query, config);
    const party = createPartySendService({
        config,
        query,
        customServer,
        broadcastServer,
        timeout: options.timeout,
        fetch: globalThis.fetch?.bind(globalThis),
    });
    const getBalances = async (address, opts = {}) => {
        if (config.protocol === 'counterparty') {
            const response = await query.getBalances({ ...opts, address, verbose: true });
            return balanceEnvelope(counterpartyBalanceRows(response), response);
        }
        // Tokens read alone: a DOGE coin-source outage must not hide Dogeparty tokens.
        const response = await query.getTokenBalances({ address: party.protocolAddress(address) });
        return balanceEnvelope(dogepartyBalanceRows(response), response.tokens);
    };

    const getAddress = async (address) => {
        if (config.protocol === 'counterparty') {
            const response = await query.getUtxos({ address, unconfirmed: true });
            let confirmed = 0n;
            let pending = 0n;
            for (const utxo of requiredRows(response, 'Counterparty UTXO service')) {
                if (!utxo || !/^\d+$/.test(String(utxo.value ?? ''))) {
                    throw new Error('Counterparty UTXO service returned an invalid balance row');
                }
                let isConfirmed;
                if (utxo.confirmations !== undefined) {
                    if (typeof utxo.confirmations !== 'number'
                        || !Number.isSafeInteger(utxo.confirmations)
                        || utxo.confirmations < 0) {
                        throw new Error('Counterparty UTXO service returned an invalid balance row');
                    }
                    isConfirmed = utxo.confirmations > 0;
                } else if (typeof utxo.status?.confirmed === 'boolean') {
                    isConfirmed = utxo.status.confirmed;
                } else {
                    throw new Error('Counterparty UTXO service returned an invalid balance row');
                }
                if (isConfirmed) confirmed += BigInt(utxo.value);
                else pending += BigInt(utxo.value);
            }
            return nativeAddress(
                decimalFromAtomic(confirmed, 8),
                decimalFromAtomic(pending, 8),
                address,
            );
        }
        const native = await query.getNativeBalance({ address: party.protocolAddress(address) });
        return nativeAddress(
            decimalFromSignedAtomic(native?.confirmedKoinu),
            decimalFromSignedAtomic(native?.unconfirmedKoinu),
            address,
        );
    };

    const getHistory = async (address, typeOrOpts, maybeOpts) => {
        const opts = typeOrOpts && typeof typeOrOpts === 'object' ? typeOrOpts : maybeOpts;
        return history.getHistory(address, opts || {});
    };
    const getUnconfirmed = async (address, opts = {}) => history.getUnconfirmed(address, opts);

    const getToken = async (tick) => tokenInfoRow(
        tick,
        config.protocol === 'counterparty'
            ? await query.getAssetInfo(tick)
            : await query.getAssetInfo({ asset: tick }),
    );

    // Answer reachability probes from the protocol server, sharing one read for 20 s.
    // (PartyWallet has no encoder or hub; the protocol API is the only service.)
    let healthRead = null;
    let healthAt = 0;
    const protocolHealth = () => {
        if (!healthRead || Date.now() - healthAt > 20_000) {
            healthAt = Date.now();
            healthRead = Promise.resolve().then(() => query.getNetworkInfo());
            healthRead.catch(() => { healthRead = null; });
        }
        return healthRead.then(() => true);
    };

    const explorer = new Proxy({
        coin: config.coin,
        getHistory,
    }, {
        get(target, property, receiver) {
            if (typeof property === 'symbol' || property === 'then') {
                return Reflect.get(target, property, receiver);
            }
            if (Reflect.has(target, property)) return Reflect.get(target, property, receiver);
            return refuse(`explorer.${String(property)}`, network);
        },
    });

    const sdk = {
        partyWallet: true,
        party,
        network,
        options: { network, timeout: options.timeout, retry: options.retry },
        wallet: localSurface(localSdk.wallet, LOCAL_WALLET_METHODS, 'wallet', network),
        auth: localSurface(localSdk.auth, LOCAL_AUTH_METHODS, 'auth', network),
        explorer,
        encoder: localSurface({
            ping: protocolHealth,
            broadcastTx: (txHex, metadata) => party.broadcast(txHex, metadata),
        }, ['ping', 'broadcastTx'], 'encoder', network),
        decoder: party.decoder,
        hub: localSurface({ ping: protocolHealth }, ['ping'], 'hub', network),
        getStatus: async () => { await protocolHealth(); return {}; },
        getAddress,
        getBalances,
        getBalancesBatch: batchUnsupported,
        getHistory,
        getToken,
        getUnconfirmed,
        ...markets,
        connectWs: async () => null,
        disconnectWs: () => {},
        onAddress: () => () => {},
        onOrderMatch: () => () => {},
        onDispenser: () => () => {},
        onCoinpayRequired: () => () => {},
        init: async () => {},
        close: () => {},
    };

    return new Proxy(sdk, {
        get(target, property, receiver) {
            if (typeof property === 'symbol' || property === 'then') {
                return Reflect.get(target, property, receiver);
            }
            if (Reflect.has(target, property)) return Reflect.get(target, property, receiver);
            return refuse(String(property), network);
        },
    });
}

// Serve key derivation for chains PartyWallet has no protocol on, and refuse all network work.
// (Wallet creation derives every registered chain's first address, Litecoin included.)
function createLocalOnlySdk(XChainSDKClass, options) {
    const network = options.network;
    const localSdk = new XChainSDKClass(options);
    const sdk = {
        network,
        options: { network },
        wallet: localSurface(localSdk.wallet, LOCAL_WALLET_METHODS, 'wallet', network),
        auth: localSurface(localSdk.auth, LOCAL_AUTH_METHODS, 'auth', network),
        init: async () => {},
        close: () => {},
    };
    return new Proxy(sdk, {
        get(target, property, receiver) {
            if (typeof property === 'symbol' || property === 'then') {
                return Reflect.get(target, property, receiver);
            }
            if (Reflect.has(target, property)) return Reflect.get(target, property, receiver);
            return refuse(String(property), network);
        },
    });
}

export function createPartySdkFactory(XChainSDKClass) {
    if (typeof XChainSDKClass !== 'function') {
        throw new TypeError('createPartySdkFactory: XChainSDKClass must be a constructor');
    }
    return function partySdkFactory(options = {}) {
        const config = CHAIN_CONFIG[options.network];
        if (!config) return createLocalOnlySdk(XChainSDKClass, options);
        return createPartySdk(XChainSDKClass, options, config);
    };
}
