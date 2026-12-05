// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { addEnglish } from '../../../store.js';

const messages = {
    'screen.OracleForm.consumerCheckFailed': 'Could not check',
    'screen.OracleForm.firstPriceWarning': 'This is the first price for this pair. It will not price anything for 24 hours, and a dispenser pointed at it before then cannot settle.',
    'screen.OracleForm.crossChainConsumerWarning': 'The wallet could not check which dispensers use this oracle. Treat the publish as if buyers are watching; dispensers selling {priceCoin} tokens are not visible from this network.',
    'screen.OracleForm.consumerWarning': 'The wallet could not check which dispensers use this oracle. Treat the publish as if buyers are watching.',
    'screen.OracleForm.noPublishedPrices': 'This address has not published any prices yet. The first one you publish starts pricing 24 hours later.',
};

addEnglish(messages);

export default messages;
