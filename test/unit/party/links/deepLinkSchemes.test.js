// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { describe, expect, it } from 'vitest';
import { registry as registryLib } from '@xchain-wallet/core';
import { deepLinkRoute } from '../../../../packages/desktop/renderer/deepLinkRoute.js';
import {
    buildRequestEnvelope,
} from '../../../../packages/core/src/uri/multisigPsbtEnvelope.js';
import {
    buildMultisigSessionLink,
} from '../../../../packages/core/src/uri/multisigSessionLink.js';

const registry = registryLib.defaultRegistry();
const BTC_ADDRESS = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq';
const DOGE_ADDRESS = 'DH5yaieqoZN36fDVciNyRueRGvGLR3mr7L';
const ALICE = `02${'11'.repeat(32)}`;
const BOB = `03${'22'.repeat(32)}`;

describe('PartyWallet deep-link routing', () => {
    it('routes the branded coin-code form through the upstream intent parser', () => {
        expect(deepLinkRoute(
            `partywallet:BTC/send?to=${BTC_ADDRESS}&amount=1`,
            registry,
        )).toMatchObject({
            view: 'send',
            sendPrefill: {
                address: BTC_ADDRESS,
                amount: '1',
                chainId: 'bitcoin-mainnet',
            },
        });
    });

    it('routes branded and legacy multisig links to the same intent', () => {
        const link = buildMultisigSessionLink(buildRequestEnvelope({
            kind: 'multisig-request-signature',
            sessionRef: {
                chainId: 'bitcoin-testnet',
                scheme: 'p2wsh-multisig',
                threshold: 2,
                cosignerPubkeys: [ALICE, BOB],
                msgHash: 'aa'.repeat(32),
                psbtHex: '70736274ff0100',
            },
        }));
        const legacy = link.replace(/^partywallet:/, 'xchain:');
        expect(deepLinkRoute(link)).toEqual({ view: 'multisig-sign', initialLink: link });
        expect(deepLinkRoute(legacy)).toEqual({ view: 'multisig-sign', initialLink: legacy });
    });

    it('routes DogeWallet payments to a Dogeparty send intent', () => {
        expect(deepLinkRoute(
            `dogewallet:${DOGE_ADDRESS}?amount=1&asset=XDP`,
            registry,
        )).toMatchObject({
            view: 'send',
            sendPrefill: {
                address: DOGE_ADDRESS,
                amount: '1',
                tick: 'XDP',
                chainId: 'dogecoin-mainnet',
            },
        });
    });
});
