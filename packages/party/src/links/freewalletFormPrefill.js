// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

/**
 * Convert a shared FreeWallet route into the exact props its destination form
 * accepts. The sequence remounts an already-open form when a newer link arrives.
 * Icon metadata deliberately stops at the route boundary. A validated
 * callback href crosses as inert prefill data for the post-sign seam.
 *
 * @param {Record<string, any> | null} route
 * @param {{ sequence: number } | null} previous
 * @returns {{ sequence: number, view: string, props: Record<string, any> } | null}
 */
export function nextFreewalletFormPrefill(route, previous) {
    let props;
    if (route?.view === 'sign-message' && route.signMessagePrefill) {
        props = {
            prefill: {
                message: route.signMessagePrefill.message,
                address: route.signMessagePrefill.address,
                chainFamily: route.signMessagePrefill.chainFamily,
                ...(route.callbackConfirmation?.url
                    ? { callback: route.callbackConfirmation.url }
                    : {}),
            },
        };
    } else if (route?.view === 'broadcast' && route.broadcastPrefill) {
        props = { initialMessage: route.broadcastPrefill.message };
    } else if (route?.view === 'sign-psbt' && typeof route.psbtPrefill === 'string') {
        props = { initialPsbt: route.psbtPrefill };
    } else {
        return null;
    }

    return {
        sequence: (previous?.sequence || 0) + 1,
        view: route.view,
        props,
    };
}

/**
 * Remember when a prefilled form has appeared, then discard its payload as
 * soon as navigation leaves that form. A pending payload survives unrelated
 * views until its destination appears, which covers lock and launch holds.
 *
 * @param {{ sequence: number, view: string, props: Record<string, any>, wasShown?: boolean } | null} previous
 * @param {string} activeView
 * @returns {{ sequence: number, view: string, props: Record<string, any>, wasShown?: boolean } | null}
 */
export function advanceFreewalletFormPrefillView(previous, activeView) {
    if (!previous) return null;
    if (activeView === previous.view) {
        return previous.wasShown ? previous : { ...previous, wasShown: true };
    }
    return previous.wasShown ? null : previous;
}
