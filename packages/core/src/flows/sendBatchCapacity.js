// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { envelopeChainFor } from './envelopeSelection.js';
import { ENVELOPE_MAX_PAYLOAD } from './fileSizeLimits.js';
import { buildSendParams } from './sendLegs.js';
import { MAX_VERIFIABLE_ACTION_BYTES, variadicActionBytes } from './variadicActionSize.js';

/**
 * @param {{ chain?: object, signerSupportsEnvelope?: boolean }} args
 * @returns {{ carrier: 'envelope'|'data', maxBytes: number }}
 */
export function sendBatchCapacity({ chain, signerSupportsEnvelope } = {}) {
    if (envelopeChainFor(chain) && signerSupportsEnvelope === true) {
        return { carrier: 'envelope', maxBytes: ENVELOPE_MAX_PAYLOAD };
    }
    return { carrier: 'data', maxBytes: MAX_VERIFIABLE_ACTION_BYTES };
}

/**
 * @param {Array<{ to: string, tick: string, amount: string, memo?: string }>} legs
 * @param {{ maxBytes: number }} capacity
 * @returns {number}
 */
export function legsThatFit(legs, capacity) {
    if (!Array.isArray(legs) || legs.length === 0) return 0;
    const maxBytes = Number(capacity?.maxBytes);
    if (!Number.isFinite(maxBytes) || maxBytes < 0) return 0;

    let low = 0;
    let high = legs.length;
    while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        const params = buildSendParams(legs.slice(0, middle));
        if (variadicActionBytes('SEND', params) <= maxBytes) low = middle;
        else high = middle - 1;
    }
    return low;
}
