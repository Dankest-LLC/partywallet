// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

package io.xchain.wallet.android.wear

import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.Composable
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import io.xchain.wallet.android.wear.ui.BalanceLine
import io.xchain.wallet.android.wear.ui.BalanceText
import io.xchain.wallet.android.wear.ui.BalancesDisplay
import io.xchain.wallet.android.wear.ui.BalancesScreen
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "w227dp-h227dp-round-watch-xhdpi")
class BalancesScreenTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    private lateinit var activity: ComponentActivity

    @Before
    fun setUp() {
        activity = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
    }

    @Test
    fun rendersOnlyTotalTokenRowsAndMenu() {
        var menuTaps = 0
        activity.setContent { screen { menuTaps += 1 } }

        compose.onNodeWithContentDescription("Menu").assertIsDisplayed().performClick()
        compose.onNodeWithText("\$64,000.00").assertIsDisplayed()
        compose.onNodeWithText("Bitcoin").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("\$63,000.00").assertIsDisplayed()
        listOf("Alerts", "Receive", "Status", "1 request waiting").forEach { label ->
            compose.onNodeWithText(label).assertDoesNotExist()
        }
        compose.runOnIdle { assertEquals(1, menuTaps) }
    }

    @Test
    fun usesOneTransformingListWithRotaryScrolling() {
        activity.setContent { screen() }
        compose.onAllNodes(hasScrollToNodeAction()).assertCountEquals(1)

        val source = repoFile(
            "packages/mobile/android/wear/src/main/kotlin/" +
                "io/xchain/wallet/android/wear/ui/BalancesScreen.kt",
        ).readText()
        assertEquals(1, Regex("""\bTransformingLazyColumn\s*\(""").findAll(source).count())
        assertTrue(
            Regex(
                """rotaryScrollableBehavior\s*=\s*""" +
                    """RotaryScrollableDefaults\.behavior\(listState\)""",
            ).containsMatchIn(source),
        )
    }

    @Test
    fun onlyTokenRowsBelongToScrollableList() {
        activity.setContent { screen() }
        val insideScrollableList = hasAnyAncestor(hasScrollToNodeAction())

        compose.onNodeWithContentDescription("Menu").assert(!insideScrollableList)
        compose.onNodeWithText("\$64,000.00").assert(!insideScrollableList)
        compose.onNodeWithText("Bitcoin").assert(insideScrollableList)
    }

    @Composable
    private fun screen(onMenu: () -> Unit = {}) = BalancesScreen(
        display = BalancesDisplay(
            header = BalanceText(text = "\$64,000.00"),
            lines = listOf(
                BalanceLine(
                    name = "Bitcoin",
                    primary = BalanceText(text = "\$63,000.00"),
                    secondary = BalanceText(text = "1 BTC"),
                ),
            ),
            banners = listOf("state.unreachable"),
            ageLine = "state.age",
            requestKey = "w1.requestWaiting",
        ),
        onMenu = onMenu,
        text = ::text,
    )

    @Composable
    private fun text(key: String): String = mapOf(
        "w1.menu" to "Menu",
        "state.amountHidden" to "Amount hidden",
        "state.locked" to "Locked on phone",
        // PartyWallet fork seam: Exercise the branded stale state.
        "state.stale24h" to "Open PartyWallet on your phone to refresh",
        "state.unreachable" to "Phone not in range",
        "w1.coinPosition" to "{n} of {total}",
        "w1.coins" to "Coins",
        "w1.list" to "List",
        "w1.showCoins" to "Show one coin at a time",
        "w1.showList" to "Show the list",
        "w1.walletTotal" to "Wallet total",
    ).getValue(key)

    private fun repoFile(path: String): File {
        var directory = File(requireNotNull(System.getProperty("user.dir"))).canonicalFile
        repeat(8) {
            File(directory, path).takeIf(File::isFile)?.let { return it }
            directory = directory.parentFile ?: return@repeat
        }
        throw AssertionError("Missing repository file: $path")
    }
}
