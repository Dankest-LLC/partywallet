// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

function requiredString(value, label) {
    if (typeof value !== 'string' || value.trim() === '') {
        throw new TypeError(`PendingJournal: ${label} must be a non-empty string`);
    }
    return value.trim();
}

function firstValue(record, keys) {
    for (const key of keys) {
        if (record[key] !== undefined && record[key] !== null) return record[key];
    }
    return undefined;
}

function normalizedVout(value) {
    const number = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
    if (!Number.isSafeInteger(number) || number < 0) {
        throw new TypeError('PendingJournal: UTXO vout must be a non-negative integer');
    }
    return number;
}

function optionalInteger(value) {
    if (value === undefined || value === null || value === '') return null;
    const text = String(value);
    if (!/^\d+$/.test(text)) {
        throw new TypeError('PendingJournal: UTXO value must be a non-negative integer');
    }
    return text;
}

function normalizedUtxo(value, fallbackTxid) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new TypeError('PendingJournal: UTXO must be an object');
    }
    return {
        txid: requiredString(
            firstValue(value, ['txid', 'tx_hash', 'txHash', 'hash']) ?? fallbackTxid,
            'UTXO txid',
        ).toLowerCase(),
        vout: normalizedVout(firstValue(value, ['vout', 'output_index', 'outputIndex', 'n', 'index'])),
        value: optionalInteger(value.value ?? value.amount ?? value.satoshis),
        scriptPubKey: firstValue(value, ['script_pub_key', 'scriptPubKey', 'scriptPubKeyHex', 'script']) == null
            ? null
            : String(firstValue(value, ['script_pub_key', 'scriptPubKey', 'scriptPubKeyHex', 'script'])),
    };
}

function normalizedUtxos(value, fallbackTxid) {
    if (value === undefined || value === null) return [];
    const values = Array.isArray(value) ? value : [value];
    const byOutpoint = new Map();
    for (const item of values) {
        const utxo = normalizedUtxo(item, fallbackTxid);
        byOutpoint.set(`${utxo.txid}:${utxo.vout}`, utxo);
    }
    return [...byOutpoint.values()];
}

function normalizedEntry(value, now) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new TypeError('PendingJournal: broadcast must be an object');
    }
    const txid = requiredString(value.txid ?? value.tx_hash ?? value.txHash, 'txid').toLowerCase();
    const send = value.send ?? value.params ?? null;
    if (send !== null && (typeof send !== 'object' || Array.isArray(send))) {
        throw new TypeError('PendingJournal: send must be an object or null');
    }
    return {
        txid,
        source: requiredString(value.source ?? value.fromAddress ?? value.address, 'source'),
        chain: value.chain == null ? null : String(value.chain),
        network: value.network == null ? null : String(value.network),
        action: value.action == null ? 'send' : String(value.action),
        send: send === null ? null : structuredClone(send),
        spent: normalizedUtxos(value.spent),
        change: normalizedUtxos(value.change, txid),
        createdAt: value.createdAt == null ? now() : String(value.createdAt),
    };
}

export class PendingJournal {
    constructor({ now = () => new Date().toISOString() } = {}) {
        this.now = now;
        this.entries = [];
        this.pendingWrite = Promise.resolve();
    }

    async list() {
        await this.pendingWrite;
        return structuredClone(this.entries);
    }

    async recordBroadcast(value) {
        const operation = this.pendingWrite.then(() => {
            const entry = normalizedEntry(value, this.now);
            const index = this.entries.findIndex((candidate) => candidate.txid === entry.txid);
            if (index === -1) this.entries.push(entry);
            else this.entries[index] = entry;
            return structuredClone(entry);
        });
        this.pendingWrite = operation.then(() => undefined, () => undefined);
        return operation;
    }
}
