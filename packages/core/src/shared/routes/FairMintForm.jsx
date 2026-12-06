// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { Suspense, lazy } from 'react';
import { t } from '../../i18n/index.js';

// PartyWallet fork seam: expose the fork form to shared route discovery lazily.
const LazyFairMintForm = lazy(() => import('../../../../party/src/forms/FairMintForm.jsx')
    .then((module) => module.loadFairMintForm()));

export function FairMintForm(props) {
    return (
        <Suspense fallback={<h1>{t('party.actions.fairMint')}</h1>}>
            <LazyFairMintForm {...props} />
        </Suspense>
    );
}
