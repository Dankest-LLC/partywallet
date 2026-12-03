// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

const POST_DEMO_INTENT_KEY = 'xc:postDemoOnboardingStep';
const POST_DEMO_INTENTS = new Set(['create', 'import', 'import-freewallet']);

/** Read and clear the demo onboarding handoff without loading the wipe implementation. */
export function takePostDemoIntent() {
    let raw = null;
    try {
        raw = globalThis.localStorage?.getItem(POST_DEMO_INTENT_KEY) || null;
        globalThis.localStorage?.removeItem(POST_DEMO_INTENT_KEY);
    } catch {
        return null;
    }
    return POST_DEMO_INTENTS.has(raw) ? raw : null;
}
