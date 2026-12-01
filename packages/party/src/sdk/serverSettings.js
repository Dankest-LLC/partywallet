// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { counterpartyDescriptor } from '../../../protocol-counterparty/src/descriptor.ts';
import { dogepartyDescriptor } from '../../../protocol-dogeparty/src/descriptor.ts';

export const PARTY_SERVER_MESSAGES = Object.freeze({
    page: Object.freeze({
        summaryDefault: 'Default server',
        summaryCustom: 'Custom server',
        changesTitle: 'Server changes',
        changesNotice: "Saving makes this the server PartyWallet uses for this network right away. The URL format is checked here, but the server isn't contacted until the wallet uses it. If it can't be reached, balances, history, assets, and transactions may be unavailable.",
        save: 'Save server',
        saving: 'Saving server…',
    }),
    counterparty: Object.freeze({
        label: 'Counterparty API server',
        help: 'The Counterparty API used for balances, history, assets, and health checks.',
    }),
    dogeparty: Object.freeze({
        label: 'Dogeparty API server',
        help: 'The Dogeparty JSON-RPC API used for protocol balances, history, assets, and health checks.',
    }),
    dogecoinBroadcast: Object.freeze({
        label: 'Dogecoin node for broadcasts',
        help: 'The Dogecoin Core JSON-RPC server used to broadcast signed regtest transactions.',
    }),
});

const SERVER_SETTINGS = Object.freeze({
    'bitcoin-mainnet': Object.freeze({
        protocol: 'counterparty',
        defaultUrl: counterpartyDescriptor.networks.mainnet.defaultServers[0],
        registryDefaultUrl: 'https://explorer.xchain.io',
    }),
    'bitcoin-testnet': Object.freeze({
        protocol: 'counterparty',
        defaultUrl: counterpartyDescriptor.networks.testnet4.defaultServers[0],
        registryDefaultUrl: 'https://explorer.xchain.io',
    }),
    'bitcoin-regtest': Object.freeze({
        protocol: 'counterparty',
        defaultUrl: 'http://127.0.0.1:24000',
        registryDefaultUrl: 'http://localhost:18080',
    }),
    'dogecoin-mainnet': Object.freeze({
        protocol: 'dogeparty',
        defaultUrl: dogepartyDescriptor.networks.mainnet.defaultServers[0],
        registryDefaultUrl: 'https://explorer.xchain.io',
    }),
    'dogecoin-testnet': Object.freeze({
        protocol: 'dogeparty',
        defaultUrl: dogepartyDescriptor.networks.testnet.defaultServers[0],
        registryDefaultUrl: 'https://explorer.xchain.io',
    }),
    'dogecoin-regtest': Object.freeze({
        protocol: 'dogeparty',
        defaultUrl: 'http://127.0.0.1:24005/rpc/',
        registryDefaultUrl: 'http://localhost:18080',
        broadcastDefaultUrl: 'http://127.0.0.1:28335',
        registryBroadcastDefaultUrl: 'http://localhost:3123',
    }),
});

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1']);
const HOSTNAME_RE = /^(?:[a-z0-9.-]+|\[[0-9a-f:.]+\])$/i;

export function partyServerSettings(chainId) {
    const settings = SERVER_SETTINGS[chainId];
    if (!settings) return null;
    const messages = PARTY_SERVER_MESSAGES[settings.protocol];
    const fields = [{
        field: 'explorerUrl',
        defaultUrl: settings.defaultUrl,
        label: messages.label,
        help: messages.help,
    }];
    if (settings.broadcastDefaultUrl) {
        fields.push({
            field: 'encoderUrl',
            defaultUrl: settings.broadcastDefaultUrl,
            label: PARTY_SERVER_MESSAGES.dogecoinBroadcast.label,
            help: PARTY_SERVER_MESSAGES.dogecoinBroadcast.help,
        });
    }
    return Object.freeze({
        ...settings,
        messages,
        fields: Object.freeze(fields.map((field) => Object.freeze(field))),
    });
}

export function partyServerSummary(options = {}) {
    if (!options.custom) return PARTY_SERVER_MESSAGES.page.summaryDefault;
    try {
        return new URL(options.explorerUrl).host || PARTY_SERVER_MESSAGES.page.summaryCustom;
    } catch {
        return PARTY_SERVER_MESSAGES.page.summaryCustom;
    }
}

export function validatePartyServerUrl(value) {
    if (typeof value !== 'string' || value.trim() === '') return false;
    let parsed;
    try {
        parsed = new URL(value.trim());
    } catch {
        return false;
    }
    if (!parsed.hostname || !HOSTNAME_RE.test(parsed.hostname)) return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.protocol === 'https:') return true;
    return parsed.protocol === 'http:' && LOOPBACK_HOSTS.has(parsed.hostname);
}

export function customPartyServerFromOptions(chainId, options = {}) {
    const settings = SERVER_SETTINGS[chainId];
    if (!settings || typeof options.explorerUrl !== 'string') return null;
    const candidate = options.explorerUrl.trim();
    if (!candidate || candidate === settings.registryDefaultUrl) return null;
    if (!validatePartyServerUrl(candidate)) {
        throw new TypeError('PartyWallet protocol server must use HTTPS, or HTTP on localhost');
    }
    return candidate.replace(/\/+$/, '');
}

export function customPartyBroadcastServerFromOptions(chainId, options = {}) {
    const settings = SERVER_SETTINGS[chainId];
    if (!settings?.broadcastDefaultUrl || typeof options.encoderUrl !== 'string') return null;
    const candidate = options.encoderUrl.trim();
    if (!candidate || candidate === settings.registryBroadcastDefaultUrl) return null;
    if (!validatePartyServerUrl(candidate)) {
        throw new TypeError('PartyWallet broadcast server must use HTTPS, or HTTP on localhost');
    }
    return candidate.replace(/\/+$/, '');
}

// Name the server settings page for PartyWallet users, who reach it without Developer Mode.
export const PARTY_SERVERS_PAGE = Object.freeze({
    title: 'Servers',
    description: 'Choose the Counterparty and Dogeparty servers this wallet reads from',
    showRegistryRefresh: false,
});
