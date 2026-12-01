// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

package io.xchain.wallet.android.wear

import android.graphics.Color
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.wear.ambient.AmbientLifecycleObserver
import androidx.wear.compose.material3.MaterialTheme
import io.xchain.wallet.android.wear.data.Snapshot
import io.xchain.wallet.android.wear.data.WatchPrefs
import io.xchain.wallet.android.wear.nav.WatchNav
import io.xchain.wallet.android.wear.render.WearRenderFrames
import io.xchain.wallet.android.wear.render.captureFrame
import io.xchain.wallet.android.wear.render.writeFrame
import io.xchain.wallet.android.wear.ui.LocalAmbientObserverFactory
import java.io.File
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

// Render the four Play Wear listing scenes through the real WatchNav over the PartyWallet demo snapshot.
// (Frames land in WEAR_RENDER_OUT as listing-<scene>-<size>.png; the fixture comes from listingFixture.test.js.)
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class RenderListingScreenshotsTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    private val snapshot by lazy {
        Json.decodeFromString<Snapshot>(repoFile(FIXTURE).readText())
    }

    @Test
    fun rendersBalances() = scene("01-balances", hideAmounts = false, open = null, expect = "$3,500.00")

    @Test
    fun rendersAlerts() = scene("02-alerts", hideAmounts = false, open = "Alerts", expect = "100 XCP received.")

    @Test
    fun rendersReceiveQr() = scene(
        "03-receive-qr", hideAmounts = false, open = "Receive", expect = "DBus", pageUp = true, sizes = ALL_SIZES,
    )

    // Render the longer Bitcoin receive page too, so the address inset is checked on the widest address.
    @Test
    fun rendersReceiveBitcoinPage() = scene(
        "receive-bitcoin", hideAmounts = false, open = "Receive", expect = "bc1q", sizes = ALL_SIZES,
    )

    @Test
    fun rendersHiddenAmounts() = scene("04-hide-amounts", hideAmounts = true, open = null, expect = "Counterparty")

    private fun scene(
        name: String,
        hideAmounts: Boolean,
        open: String?,
        expect: String,
        pageUp: Boolean = false,
        sizes: List<WearRenderFrames.Size> = LISTING_SIZE,
    ) {
        sizes.forEach { size ->
            val frame = WearRenderFrames.frameName("listing", name, size)
            RuntimeEnvironment.setQualifiers(size.qualifiers())
            val controller = Robolectric.buildActivity(ComponentActivity::class.java).setup()
            try {
                val activity = controller.get()
                // Paint the window as a watch does (Wear's device theme is black).
                activity.window.decorView.setBackgroundColor(Color.BLACK)
                val prefs = WatchPrefs(activity).also { it.hideAmounts = hideAmounts }
                activity.setContent {
                    // Stub the ambient observer (the wearable compat runtime is absent under Robolectric).
                    CompositionLocalProvider(LocalAmbientObserverFactory provides { _, _ -> AwakeObserver() }) {
                        MaterialTheme {
                            WatchNav(snapshot, prefs, APP_VERSION, phoneReachable = true, now = snapshot.builtAt)
                        }
                    }
                }
                compose.waitForIdle()
                // Balances stays at its natural top so the total and the Updated line show whole.
                open?.let { compose.onNodeWithText(it).performClick() }
                compose.waitForIdle()
                if (pageUp) {
                    // Swipe the receive pager to its Dogecoin page (the XDP address).
                    compose.onRoot().performTouchInput { swipeUp() }
                    compose.waitForIdle()
                }

                val texts = renderedTexts()
                assertTrue("$frame did not render $expect; rendered: $texts", texts.any { it.contains(expect) })
                BANNED.forEach { banned ->
                    assertTrue(
                        "$frame shows banned text $banned: $texts",
                        texts.none { it.contains(banned, ignoreCase = true) },
                    )
                }
                if (hideAmounts) {
                    assertTrue("$frame still shows a fiat amount: $texts", texts.none { it.contains("$") })
                    assertTrue("$frame shows no masked amount: $texts", texts.any { it == "••••" })
                }

                val bitmap = captureFrame(activity)
                assertEquals("$frame width", size.pixelSide(), bitmap.width)
                assertEquals("$frame height", size.pixelSide(), bitmap.height)
                writeFrame(bitmap, frame)
            } catch (failure: Throwable) {
                throw AssertionError(frame).apply { initCause(failure) }
            } finally {
                controller.pause().stop().destroy()
            }
        }
    }

    private fun renderedTexts(): List<String> = compose.onAllNodes(
        SemanticsMatcher.keyIsDefined(SemanticsProperties.Text),
        useUnmergedTree = true,
    ).fetchSemanticsNodes().flatMap { node -> node.config[SemanticsProperties.Text].map { it.text } }

    private fun repoFile(path: String): File {
        var directory = File(requireNotNull(System.getProperty("user.dir"))).canonicalFile
        repeat(8) {
            File(directory, path).takeIf(File::isFile)?.let { return it }
            directory = directory.parentFile ?: return@repeat
        }
        throw AssertionError("Missing repository file: $path")
    }

    private class AwakeObserver : AmbientLifecycleObserver {
        override val isAmbient = false
    }

    private companion object {
        const val FIXTURE = "test/fixtures/party/watch-listing/snapshot-demo.json"
        const val APP_VERSION = "0.2.0"
        // Render the listing at 454 px large round (the size Play ships); receive checks both sizes.
        val LISTING_SIZE = listOf(WearRenderFrames.Size.LARGE_ROUND)
        val ALL_SIZES = WearRenderFrames.Size.entries.toList()
        val BANNED = listOf("XChain", "Litecoin", "LTC", "testnet", "regtest")
    }
}
