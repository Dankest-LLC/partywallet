// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { partyServerSettings, validatePartyServerUrl } from './serverSettings.js';

function counterpartyServer(chainId, settings) {
    const server = partyServerSettings(chainId);
    if (server?.protocol !== 'counterparty') {
        throw new TypeError('Open fair minters are available on Counterparty only.');
    }
    const override = settings?.sdkEndpoints?.[chainId];
    const configured = override?.custom === true ? override.explorerUrl : null;
    const candidate = typeof configured === 'string' && configured.trim()
        ? configured.trim()
        : server.defaultUrl;
    if (!validatePartyServerUrl(candidate)) {
        throw new TypeError('PartyWallet protocol server must use HTTPS, or HTTP on localhost');
    }
    return candidate.replace(/\/+$/, '');
}

/** Read every open fair minter from the Counterparty server selected for a chain. */
export async function getOpenFairMinters({ chainId, messaging, fetch: requestFetch } = {}) {
    if (typeof chainId !== 'string' || !chainId) {
        throw new TypeError('Counterparty chain is required.');
    }
    const fetchImpl = requestFetch ?? globalThis.fetch;
    if (typeof fetchImpl !== 'function') throw new TypeError('Counterparty server reads are unavailable.');
    const settings = typeof messaging?.getSettings === 'function'
        ? await messaging.getSettings()
        : null;
    const url = `${counterpartyServer(chainId, settings)}/v2/fairminters?status=open`;
    const response = await fetchImpl(url, { headers: { accept: 'application/json' } });
    if (!response?.ok) {
        throw new Error(`Counterparty fair minters request failed with HTTP ${response?.status ?? 'unknown'}`);
    }
    return response.json();
}
