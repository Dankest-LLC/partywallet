// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { composeActionForConfirm } from '../../../core/src/flows/composeActionForConfirm.js';
import { prebuiltPsbtFromComposed } from '../../../core/src/flows/prebuiltPsbtFromComposed.js';

export async function partyPrebuiltPsbtForCoinpay({
    opts, actionData, source, payeeAddress, coinAmount,
}) {
    const sdk = typeof opts.sdkRegistry?.get === 'function'
        ? opts.sdkRegistry.get(opts.chainId)
        : null;
    if (sdk?.partyWallet !== true || opts.prebuiltPsbt) return opts.prebuiltPsbt ?? null;

    const composed = await composeActionForConfirm({
        vault: opts.vault,
        chainRegistry: opts.chainRegistry,
        sdkRegistry: opts.sdkRegistry,
        chainId: opts.chainId,
        actionData,
        encoderOpts: {
            pubkey: source.publicKey,
            sourceAddress: source.address,
            change: source.address,
            customOutputs: [{ address: payeeAddress, value: coinAmount }],
            ...(opts.fee !== undefined && { fee: opts.fee }),
            ...(opts.feePerKb !== undefined && { feePerKb: opts.feePerKb }),
            ...(opts.rbf !== undefined && { rbf: opts.rbf }),
        },
        source: source.address,
        ownAddresses: [source.address],
        signer: source,
    });
    return prebuiltPsbtFromComposed(composed);
}
