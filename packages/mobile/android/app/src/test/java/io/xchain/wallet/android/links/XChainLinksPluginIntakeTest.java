// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

package io.xchain.wallet.android.links;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.content.Intent;
import android.net.Uri;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

import java.lang.reflect.Method;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
public class XChainLinksPluginIntakeTest {

    private static final String[] ACCEPTED_SCHEMES = {
            "partywallet", "counterparty", "dogeparty", "freewallet", "dogewallet",
            "bitcoin", "dogecoin"
    };

    @Test
    public void acceptsExactlyThePartyWalletSchemes() {
        for (String scheme : ACCEPTED_SCHEMES) {
            assertTrue(scheme, LinkIntakeRule.acceptsCustomScheme(scheme));
        }
        assertFalse(LinkIntakeRule.acceptsCustomScheme("xchain"));
        assertFalse(LinkIntakeRule.acceptsCustomScheme("litecoin"));
        assertFalse(LinkIntakeRule.acceptsCustomScheme("https"));
        assertFalse(LinkIntakeRule.acceptsCustomScheme(null));
    }

    @Test
    public void forwardsEveryAcceptedRawUrlUnchanged() throws Exception {
        for (String scheme : ACCEPTED_SCHEMES) {
            String raw = scheme + "://balances?account=Daily%20Wallet";
            assertEquals(raw, extract(raw));
        }
        assertEquals(
                "PaRtYwAlLeT://balances?account=Daily%20Wallet",
                extract("PaRtYwAlLeT://balances?account=Daily%20Wallet"));
    }

    @Test
    public void rejectsRetiredCustomSchemes() throws Exception {
        assertNull(extract("xchain://balances"));
        assertNull(extract("litecoin:ltc1example?amount=1"));
    }

    private static String extract(String raw) throws Exception {
        Method extract = XChainLinksPlugin.class.getDeclaredMethod("extract", Intent.class);
        extract.setAccessible(true);
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(raw));
        return (String) extract.invoke(new XChainLinksPlugin(), intent);
    }
}
