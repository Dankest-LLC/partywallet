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
import { createReadOnlyRetryFetch } from './readOnlyRetryFetch.js';
import { createPartyActionIntrospection } from './actionIntrospection.js';
import { createPartyAddressPreferenceMethods } from './addressPreferences.js';
import { protocolToWalletAddress } from './addressForms.js';
import { partyAssetLongname } from '../subassetNames.js';
import { dividendPreview } from '../../../core/src/shared/utils/dividendPerUnit.js';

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

function issuanceFeeQuote(actionData, config) {
    if (!actionData || typeof actionData !== 'object'
        || String(actionData.action ?? '').toUpperCase() !== 'ISSUE') return null;
    const params = actionData.params ?? {};
    const free = () => ({ supported: true, valid: true, xchainFee: '0' });
    if (String(params.VERSION ?? '0') !== '0') {
        return free();
    }
    const asset = String(params.TICK ?? '').trim();
    if (!asset) return null;
    const reset = params.RESET === true || params.RESET === 1 || params.RESET === '1';
    const transferOnly = String(params.TRANSFER ?? '').trim() !== ''
        && !['DECIMALS', 'MAX_SUPPLY', 'MINT_SUPPLY', 'DESCRIPTION', 'MIME_TYPE']
            .some((key) => params[key] !== undefined && params[key] !== '');
    if (reset || transferOnly) return free();
    const numeric = /^A\d+$/.test(asset);
    const subasset = asset.includes('.');
    let xchainFee;
    if (config.protocol === 'dogeparty') {
        xchainFee = numeric ? '0.10' : (subasset ? '0.25' : '0.5');
    } else {
        xchainFee = numeric || subasset ? '0' : '0.5';
    }
    return { supported: true, valid: true, xchainFee };
}

const DIVIDEND_FEE_PER_RECIPIENT_ATOMIC = 20_000n;

async function dividendFeeQuote(actionData, { getHolders, getToken, source }) {
    if (!actionData || typeof actionData !== 'object'
        || String(actionData.action ?? '').toUpperCase() !== 'DIVIDEND') return null;
    const params = actionData.params ?? {};
    const tick = String(params.TICK ?? '').trim();
    const dividendTick = String(params.DIVIDEND_TICK ?? '').trim();
    const amount = String(params.AMOUNT ?? '').trim();
    if (!tick || !dividendTick || !/^\d+(?:\.\d+)?$/.test(amount) || Number(amount) <= 0) return null;

    // PartyWallet fork seam: Price the recipients locally because Party query APIs expose no fee quote.
    const [holders, dividendToken] = await Promise.all([
        getHolders(tick, { limit: Number.MAX_SAFE_INTEGER }),
        getToken(dividendTick),
    ]);
    const preview = dividendPreview({
        rows: holders?.data,
        sourceAddress: source,
        amount,
        divisibility: dividendToken?.divisibility ?? 8,
    });
    if (!preview) return null;
    return {
        supported: true,
        valid: true,
        xchainFee: decimalFromAtomic(
            BigInt(preview.eligibleCount) * DIVIDEND_FEE_PER_RECIPIENT_ATOMIC,
            8,
        ),
    };
}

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

function walletAddress(value, config) {
    return protocolToWalletAddress(value, config);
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
            displayName: partyAssetLongname(row) || row.asset,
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
            displayName: partyAssetLongname(row) || row.asset,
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

function tokenInfoRow(tick, raw, protocol, addressMapper = (value) => value) {
    if (!raw || typeof raw !== 'object') return raw;
    const divisible = raw.divisible === true || raw.divisible === 1;
    const supply = raw.supply && typeof raw.supply === 'object' ? raw.supply : {};
    const currentSupply = supply.current
        ?? raw.supply_normalized
        ?? (raw.supply && typeof raw.supply !== 'object' ? raw.supply : null)
        ?? raw.quantity
        ?? null;
    const supplyLocked = raw.locks?.max_supply === true
        || raw.locks?.max_supply === 1
        || raw.locks?.max_mint === true
        || raw.locks?.max_mint === 1
        || raw.locks?.mint === true
        || raw.locks?.mint === 1
        || raw.locks?.mint_supply === true
        || raw.locks?.mint_supply === 1
        || raw.locked === true
        || raw.locked === 1;
    const descriptionLocked = protocol === 'counterparty' && (
        raw.locks?.description === true
        || raw.locks?.description === 1
        || raw.description_locked === true
        || raw.description_locked === 1
    );
    const owner = raw.issuer ?? raw.owner ?? raw.info?.owner ?? null;
    const mappedOwner = owner === null ? null : addressMapper(owner);
    return {
        ...raw,
        ...(mappedOwner !== null ? { issuer: mappedOwner, owner: mappedOwner } : {}),
        info: {
            ...(raw.info && typeof raw.info === 'object' ? raw.info : {}),
            tick: partyAssetLongname(raw) || raw.asset || tick,
            description: raw.description ?? raw.info?.description ?? null,
            owner: mappedOwner,
        },
        supply: {
            ...supply,
            current: currentSupply,
            max: supplyLocked ? currentSupply : null,
        },
        locks: {
            ...(raw.locks && typeof raw.locks === 'object' ? raw.locks : {}),
            max_supply: supplyLocked,
            max_mint: supplyLocked,
            mint: supplyLocked,
            mint_supply: supplyLocked,
            description: descriptionLocked,
        },
        divisibility: divisible ? 8 : 0,
    };
}

function positiveInteger(value, fallback) {
    const number = Number(value);
    return Number.isSafeInteger(number) && number > 0 ? number : fallback;
}

function listPage(opts = {}, defaultLimit = 200) {
    const limit = positiveInteger(opts.limit, defaultLimit);
    const page = positiveInteger(opts.page, 1);
    return { limit, page, offset: (page - 1) * limit };
}

function responseTotal(response, fallback) {
    const total = Number(response?.total ?? fallback);
    return Number.isSafeInteger(total) && total >= fallback ? total : fallback;
}

async function allCounterpartyHolders(query, tick) {
    const rows = [];
    const cursors = new Set();
    let cursor;
    for (let page = 0; page < 100; page += 1) {
        const response = await query.getAssetHolders({
            asset: tick,
            limit: 1000,
            verbose: true,
            ...(cursor === undefined ? {} : { cursor }),
        });
        rows.push(...rowsOf(response));
        const next = response?.next_cursor;
        if (next === null || next === undefined || next === '') return rows;
        const key = String(next);
        if (cursors.has(key)) throw new Error('Counterparty holders returned a repeated cursor');
        cursors.add(key);
        cursor = next;
    }
    throw new Error('Counterparty holders exceeded the page limit');
}

function ownedTokenRow(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const tick = raw.asset_longname || raw.asset || raw.tick;
    if (typeof tick !== 'string' || tick.length === 0) return null;
    const supply = raw.supply_normalized ?? raw.supply ?? null;
    const divisibility = raw.divisible === true || raw.divisible === 1
        ? 8
        : (raw.divisible === false || raw.divisible === 0 ? 0 : null);
    return {
        tick,
        supply: supply === null ? null : String(supply),
        max_supply: raw.max_supply == null ? null : String(raw.max_supply),
        description: typeof raw.description === 'string' ? raw.description : null,
        locked: raw.locked === true || raw.locked === 1,
        divisibility,
    };
}

function uniqueOwnedTokenRows(response) {
    const byTick = new Map();
    for (const raw of rowsOf(response)) {
        const row = ownedTokenRow(raw);
        if (row) byTick.set(row.tick, row);
    }
    return [...byTick.values()];
}

async function currentDogepartyOwnedTokenRows(query, issuances, issuer, invalidateAsset) {
    const issuanceByAsset = new Map();
    for (const raw of rowsOf(issuances)) {
        if (raw && typeof raw === 'object' && typeof raw.asset === 'string' && raw.asset) {
            issuanceByAsset.set(raw.asset, raw);
        }
    }
    const assets = [...issuanceByAsset.keys()];
    if (assets.length === 0) return [];
    for (const asset of assets) invalidateAsset(asset);
    const current = await query.getAssetsInfo({ assets });
    const byTick = new Map();
    for (const raw of rowsOf(current)) {
        const owner = raw?.owner ?? raw?.issuer ?? raw?.info?.owner ?? null;
        if (owner !== issuer) continue;
        const issuance = issuanceByAsset.get(raw?.asset);
        const row = ownedTokenRow({
            ...raw,
            asset_longname: raw?.asset_longname ?? issuance?.asset_longname,
            description: raw?.description ?? issuance?.description,
        });
        if (!row) continue;
        if (raw.supply_normalized == null && row.supply !== null) {
            row.supply = decimalFromAtomic(row.supply, row.divisibility ?? 0) ?? row.supply;
        }
        byTick.set(row.tick, row);
    }
    return [...byTick.values()];
}

function detailRow(response) {
    if (Array.isArray(response)) return response[0] ?? null;
    if (Array.isArray(response?.result)) return response.result[0] ?? null;
    if (response?.result && typeof response.result === 'object') return response.result;
    return response && typeof response === 'object' ? response : null;
}

function transactionActions(raw, order) {
    const actions = [];
    for (const event of Array.isArray(raw?.events) ? raw.events : []) {
        if (String(event?.event).toUpperCase() !== 'OPEN_ORDER') continue;
        const params = event?.params && typeof event.params === 'object' ? event.params : {};
        const index = params.tx_index ?? raw.tx_index;
        if (index == null) continue;
        actions.push({
            ...params,
            action: 'ORDER',
            action_index: String(index),
            status: /^invalid/i.test(String(params.status ?? '')) ? String(params.status) : 'valid',
        });
    }
    if (actions.length > 0 || !order) return actions;
    const index = order.tx_index ?? order.action_index;
    if (index == null) return actions;
    actions.push({
        ...order,
        action: 'ORDER',
        action_index: String(index),
        status: /^invalid/i.test(String(order.status ?? '')) ? String(order.status) : 'valid',
    });
    return actions;
}

// Merge holder rows by address (Counterparty lists balance, order escrow and dispenser escrow separately).
function mergeHolderRows(rows) {
    const byAddress = new Map();
    for (const row of rows) {
        const address = row?.address ?? row?.ADDRESS;
        const atomic = /^\d+$/.test(String(row?.quantity ?? '')) ? BigInt(row.quantity) : null;
        if (typeof address !== 'string' || atomic === null) return rows;
        const seen = byAddress.get(address);
        if (seen) { seen.quantity += atomic; seen.merged = true; }
        else byAddress.set(address, { row, quantity: atomic, merged: false });
    }
    return [...byAddress.values()].map(({ row, quantity, merged }) => {
        if (!merged) return row;
        const { quantity_normalized: normalized, ...rest } = row;
        // Keep divisibility once the per-row normalized amount no longer matches the sum.
        const divisible = typeof row.divisible === 'boolean' || typeof row.divisible === 'number'
            ? row.divisible
            : (typeof normalized === 'string' ? normalized.includes('.') : undefined);
        return { ...rest, ...(divisible === undefined ? {} : { divisible }), quantity: quantity.toString() };
    });
}

function holderRow(raw, decimals, addressMapper = (value) => value) {
    if (!raw || typeof raw !== 'object') return null;
    const address = raw.address ?? raw.ADDRESS;
    if (typeof address !== 'string' || address.length === 0) return null;
    const amount = raw.quantity_normalized
        ?? raw.amount
        ?? decimalFromAtomic(raw.quantity, decimals);
    if (amount === null || amount === undefined) return null;
    return { ...raw, address: addressMapper(address), amount: String(amount) };
}

function createProtocolClient(config, timeout, customServer, fetch) {
    const options = Number.isInteger(timeout) && timeout > 0 ? { timeoutMs: timeout } : {};
    if (config.protocol === 'counterparty') {
        return createCounterpartyQueryClient({
            servers: customServer ? [customServer] : config.defaultServers,
            explorers: customServer || !config.explorer ? [] : [config.explorer],
            fetch,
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
        fetch,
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
    // PartyWallet fork seam: Retry, deduplicate, and briefly cache protocol reads.
    const queryFetch = createReadOnlyRetryFetch(globalThis.fetch?.bind(globalThis));
    const query = createProtocolClient(config, options.timeout, customServer, queryFetch);
    const history = createPartyHistoryMethods(query, config.protocol);
    const markets = createPartyMarketMethods(query, config);
    const actionIntrospection = createPartyActionIntrospection(config.descriptor);
    const party = createPartySendService({
        config,
        query,
        customServer,
        broadcastServer,
        timeout: options.timeout,
        fetch: globalThis.fetch?.bind(globalThis),
    });
    const addressPreferences = createPartyAddressPreferenceMethods({
        config,
        query,
        normalizeAddress: (address) => party.protocolAddress(address),
        fetch: globalThis.fetch?.bind(globalThis),
        timeoutMs: options.timeout,
    });
    const feeActionData = (value) => {
        if (value && typeof value === 'object') return value;
        if (typeof value !== 'string') return null;
        const parsed = party.decoder.parse(value);
        if (parsed?.ok) return { action: parsed.action, params: parsed.params };
        const [action, version, tick, dividendTick, amount, memo, ...extra] = value.split('|');
        // PartyWallet fork seam: Read draft dividends before compose registers an intent.
        if (action === 'DIVIDEND' && extra.length === 0) {
            return {
                action,
                params: {
                    VERSION: version,
                    TICK: tick,
                    DIVIDEND_TICK: dividendTick,
                    AMOUNT: amount,
                    ...(memo ? { MEMO: memo } : {}),
                },
            };
        }
        return null;
    };
    const quoteNativeFee = async (value, opts = {}) => {
        const actionData = feeActionData(value);
        return issuanceFeeQuote(actionData, config)
            ?? dividendFeeQuote(actionData, { getHolders, getToken, source: opts.source });
    };
    const preflight = async (actionString, opts = {}) => {
        const actionData = feeActionData(actionString);
        if (!actionData) throw new Error('PartyWallet could not read the composed action');
        const quote = await quoteNativeFee(actionData, opts);
        return {
            verdict: 'pass',
            restricted: false,
            findings: [],
            unverified: [],
            stateHeight: null,
            ...(quote ? { quote } : {}),
        };
    };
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
        config.protocol,
        (address) => walletAddress(address, config),
    );

    const getTokens = async (address, type, opts = {}) => {
        if (type === 'token') {
            const queryText = String(address ?? '').trim().toUpperCase();
            if (!queryText) return { data: [], total: 0 };
            // Treat an asset lookup 404 as an empty search result, not a chain failure.
            const response = await query.searchAssets({ query: queryText });
            const allRows = uniqueOwnedTokenRows(response);
            const limit = positiveInteger(opts.limit, 20);
            const data = allRows.slice(0, limit);
            return { data, total: data.length };
        }
        if (type !== 'address') throw new TypeError('getTokens: only address and token queries are supported');
        const { limit, offset } = listPage(opts);
        const protocolAddress = party.protocolAddress(address);
        const response = config.protocol === 'counterparty'
            ? await query.getOwnedAssets({ address, limit, offset, verbose: true })
            : await query.getIssuances({ issuer: protocolAddress });
        const allRows = config.protocol === 'dogeparty'
            ? await currentDogepartyOwnedTokenRows(
                query,
                response,
                protocolAddress,
                queryFetch.invalidateAsset,
            )
            : uniqueOwnedTokenRows(response);
        const data = config.protocol === 'dogeparty'
            ? allRows.slice(offset, offset + limit)
            : allRows;
        return { data, total: responseTotal(response, allRows.length) };
    };

    const getHolders = async (tick, opts = {}) => {
        const { limit, page, offset } = listPage(opts, 500);
        const allRows = mergeHolderRows(config.protocol === 'counterparty'
            ? await allCounterpartyHolders(query, tick)
            : rowsOf(await query.getAssetHolders({ asset: tick })));
        const selected = allRows.slice(offset, offset + limit);
        const data = selected
            .map((row) => holderRow(
                row,
                config.protocol === 'counterparty'
                    ? counterpartyDecimals(row)
                    : (row?.divisible === true || row?.divisible === 1 ? 8 : 0),
                (address) => walletAddress(address, config),
            ))
            .filter(Boolean);
        return {
            data,
            total: allRows.length,
            page,
            limit,
        };
    };

    const getTransaction = async (txid, type = 'tx_hash') => {
        if (type !== 'tx_hash') throw new TypeError('getTransaction: only tx_hash queries are supported');
        const response = await query.getTransaction({ txid });
        const raw = detailRow(response);
        if (!raw) return null;
        let order = null;
        const hasOrderEvent = Array.isArray(raw.events)
            && raw.events.some((event) => String(event?.event).toUpperCase() === 'OPEN_ORDER');
        if (!hasOrderEvent && typeof query.getOrder === 'function'
            && (config.protocol === 'dogeparty' || raw.transaction_type === 'order')) {
            try { order = detailRow(await query.getOrder({ hash: txid })); } catch { order = null; }
        }
        return { ...raw, actions: transactionActions(raw, order) };
    };

    const getTransactionStatus = async (txid) => query.getTransactionStatus({ txid });

    // Answer reachability probes from the protocol server, sharing one read for 20 s.
    // (PartyWallet has no encoder or hub; the protocol API is the only service.)
    let healthRead = null;
    let healthAt = 0;
    const protocolInfo = () => {
        if (!healthRead || Date.now() - healthAt > 20_000) {
            healthAt = Date.now();
            healthRead = Promise.resolve().then(() => query.getNetworkInfo());
            healthRead.catch(() => { healthRead = null; });
        }
        return healthRead;
    };
    const protocolHealth = () => protocolInfo().then(() => true);

    const broadcastTx = async (txHex, metadata) => {
        const result = await party.broadcast(txHex, metadata);
        const source = String(metadata?.source ?? '').trim();
        if (source) {
            // PartyWallet fork seam: Invalidate address reads after a successful broadcast.
            queryFetch.invalidateAddress(source);
            queryFetch.invalidateAddress(party.protocolAddress(source));
        }
        return result;
    };

    // Report the chain clock in block heights: protocol orders expire at a block, not a time.
    const chainClock = async () => {
        const info = await protocolInfo();
        const explorerNetwork = info?.network_info?.[config.networkKind === 'mainnet' ? 'mainnet' : 'testnet'];
        const height = Number(info?.block_height ?? info?.tipHeight ?? explorerNetwork?.block_height);
        if (!Number.isSafeInteger(height)) return {};
        const tip = Number(info?.backend_height ?? info?.tipHeight ?? height);
        const coin = config.coin;
        return {
            last_block: { [coin]: height },
            chain_tip: { [coin]: Number.isSafeInteger(tip) ? tip : height },
            last_block_time: { [coin]: height },
        };
    };

    const explorerGet = async (path) => {
        const pathname = String(path).split(/[?#]/, 1)[0];
        if (pathname === '/status') return chainClock();
        const action = /^\/action\/([^/]+)$/.exec(pathname);
        if (action) return markets.getAction(decodeURIComponent(action[1]));
        throw new PartyUnsupportedError(`explorer.get(${pathname})`, network);
    };

    const explorer = new Proxy({
        coin: config.coin,
        get: explorerGet,
        getHistory,
    }, {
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
            broadcastTx,
        }, ['ping', 'broadcastTx'], 'encoder', network),
        decoder: party.decoder,
        hub: localSurface({ ping: protocolHealth }, ['ping'], 'hub', network),
        getStatus: chainClock,
        getAddress,
        ...addressPreferences,
        getBalances,
        getBalancesBatch: batchUnsupported,
        getHistory,
        getHolders,
        getTransaction,
        getTransactionStatus,
        getToken,
        getTokens,
        getUnconfirmed,
        quoteNativeFee,
        preflight,
        ...actionIntrospection,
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
