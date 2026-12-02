// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

package io.xchain.wallet.android.wear

import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.Composable
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import io.xchain.wallet.android.wear.data.WatchDisplayRules.UnitsMode
import io.xchain.wallet.android.wear.ui.WatchMenuScreen
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "w227dp-h227dp-round-watch-xhdpi")
class WatchMenuScreenTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    private lateinit var activity: ComponentActivity

    @Before
    fun setUp() {
        activity = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
    }

    @Test
    fun routesRowsShowsCountsAndSelectsUnits() {
        val taps = mutableListOf<String>()
        val modes = mutableListOf<UnitsMode>()
        activity.setContent {
            screen(
                onReceive = { taps += "receive" },
                onAlerts = { taps += "alerts" },
                onRequests = { taps += "requests" },
                onModeChange = modes::add,
                onStatus = { taps += "status" },
            )
        }

        listOf("Receive", "Alerts", "Requests").forEach { label ->
            scrollTo(label).performClick()
        }
        scrollTo("2")
        scrollTo("1")
        scrollTo("Show amounts in")
        scrollTo("Units").performClick()
        scrollTo("USD").assertIsSelected()
        scrollTo("Status").performClick()

        compose.runOnIdle {
            assertEquals(listOf("receive", "alerts", "requests", "status"), taps)
            assertEquals(listOf(UnitsMode.UNITS), modes)
        }
    }

    @Test
    fun hidesRequestsWithoutWaitingWork() {
        activity.setContent { screen(waiting = 0) }

        compose.onNodeWithText("Requests").assertDoesNotExist()
    }

    @Test
    fun disablesUsdAndExplainsTestNetworks() {
        val modes = mutableListOf<UnitsMode>()
        activity.setContent {
            screen(
                mode = UnitsMode.UNITS,
                isTestNetwork = true,
                onModeChange = modes::add,
            )
        }

        scrollTo("USD").assertIsNotEnabled()
        scrollTo("No USD price on test networks")
        compose.runOnIdle { assertEquals(emptyList<UnitsMode>(), modes) }
    }

    private fun scrollTo(label: String) = compose.onNode(hasScrollToNodeAction())
        .performScrollToNode(hasText(label))
        .let { compose.onNodeWithText(label).assertIsDisplayed() }

    @Composable
    private fun screen(
        mode: UnitsMode = UnitsMode.FIAT,
        isTestNetwork: Boolean = false,
        waiting: Int = 1,
        onReceive: () -> Unit = {},
        onAlerts: () -> Unit = {},
        onRequests: () -> Unit = {},
        onModeChange: (UnitsMode) -> Unit = {},
        onStatus: () -> Unit = {},
    ) = WatchMenuScreen(
        mode = mode,
        isTestNetwork = isTestNetwork,
        unread = 2,
        waiting = waiting,
        onReceive = onReceive,
        onAlerts = onAlerts,
        onRequests = onRequests,
        onModeChange = onModeChange,
        onStatus = onStatus,
        text = ::text,
    )

    @Composable
    private fun text(key: String): String = mapOf(
        "state.status" to "Status",
        "w1.menu" to "Menu",
        "w1.noUsdTestNetworks" to "No USD price on test networks",
        "w1.receive" to "Receive",
        "w1.requests" to "Requests",
        "w1.showAmountsIn" to "Show amounts in",
        "w1.units" to "Units",
        "w1.usd" to "USD",
        "w3.title" to "Alerts",
    ).getValue(key)
}
