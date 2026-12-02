/*
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 */

package io.xchain.wallet.android.watch;

import org.json.JSONObject;

public final class OpenOnPhoneNotice {

    public static final String FALLBACK_TITLE = "Open on phone";
    public static final String NOTICE_TAG = "watch-open-on-phone";
    public static final String EXTRA_ROUTE = "xc_watch_open_route";

    private OpenOnPhoneNotice() {}

    public static String route(JSONObject value) {
        if (value == null) return null;
        Object route = value.opt("route");
        return route instanceof String && !((String) route).trim().isEmpty()
                ? (String) route : null;
    }

    public static boolean shouldPostNotice(String kind, boolean appInForeground) {
        return "openOnPhone".equals(kind) && !appInForeground;
    }

    public static String title(String storedTitle) {
        if (storedTitle == null) return FALLBACK_TITLE;
        String title = storedTitle.trim();
        return title.isEmpty() ? FALLBACK_TITLE : title;
    }

    public static String routeFromExtra(String extra) {
        return extra == null || extra.trim().isEmpty() ? null : extra;
    }
}
