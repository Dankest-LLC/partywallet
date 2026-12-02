// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

package io.xchain.wallet.android.wear.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.foundation.rotary.RotaryScrollableDefaults
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.Text
import io.xchain.wallet.android.wear.R
import io.xchain.wallet.android.wear.data.WatchDisplayRules.UnitsMode

@Composable
fun WatchMenuScreen(
    mode: UnitsMode,
    isTestNetwork: Boolean,
    unread: Int,
    waiting: Int,
    onReceive: () -> Unit,
    onAlerts: () -> Unit,
    onRequests: () -> Unit,
    onModeChange: (UnitsMode) -> Unit,
    onStatus: () -> Unit,
) = WatchMenuScreen(
    mode,
    isTestNetwork,
    unread,
    waiting,
    onReceive,
    onAlerts,
    onRequests,
    onModeChange,
    onStatus,
    ::menuText,
)

@Composable
internal fun WatchMenuScreen(
    mode: UnitsMode,
    isTestNetwork: Boolean,
    unread: Int,
    waiting: Int,
    onReceive: () -> Unit,
    onAlerts: () -> Unit,
    onRequests: () -> Unit,
    onModeChange: (UnitsMode) -> Unit,
    onStatus: () -> Unit,
    text: @Composable (String) -> String,
) {
    val state = rememberTransformingLazyColumnState()
    ScreenScaffold(scrollState = state) { padding ->
        TransformingLazyColumn(
            modifier = Modifier.fillMaxSize(),
            state = state,
            contentPadding = padding,
            rotaryScrollableBehavior = RotaryScrollableDefaults.behavior(state),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            item { Text(text("w1.menu")) }
            item { MenuButton(text("w1.receive"), onReceive) }
            item { CountButton(text("w3.title"), unread, onAlerts) }
            if (waiting > 0) {
                item { CountButton(text("w1.requests"), waiting, onRequests) }
            }
            item { Text(text("w1.showAmountsIn")) }
            item {
                ChoiceButton(text("w1.units"), mode == UnitsMode.UNITS) {
                    if (mode != UnitsMode.UNITS) onModeChange(UnitsMode.UNITS)
                }
            }
            item {
                ChoiceButton(
                    text("w1.usd"),
                    mode == UnitsMode.FIAT,
                    enabled = !isTestNetwork,
                ) {
                    if (mode != UnitsMode.FIAT) onModeChange(UnitsMode.FIAT)
                }
            }
            if (isTestNetwork) {
                item { Text(text("w1.noUsdTestNetworks")) }
            }
            item { MenuButton(text("state.status"), onStatus) }
        }
    }
}

@Composable
private fun MenuButton(label: String, onClick: () -> Unit) {
    Button(onClick = onClick, modifier = Modifier.fillMaxWidth()) { Text(label) }
}

@Composable
private fun CountButton(label: String, count: Int, onClick: () -> Unit) {
    Button(onClick = onClick, modifier = Modifier.fillMaxWidth()) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(label)
            Text(count.toString())
        }
    }
}

@Composable
private fun ChoiceButton(
    label: String,
    selected: Boolean,
    enabled: Boolean = true,
    onClick: () -> Unit,
) {
    Button(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth().semantics { this.selected = selected },
        enabled = enabled,
    ) {
        Text(label)
    }
}

@Composable
private fun menuText(key: String): String = stringResource(
    when (key) {
        "state.status" -> R.string.state_status
        "w1.menu" -> R.string.w1_menu
        "w1.noUsdTestNetworks" -> R.string.w1_no_usd_test_networks
        "w1.receive" -> R.string.w1_receive
        "w1.requests" -> R.string.w1_requests
        "w1.showAmountsIn" -> R.string.w1_show_amounts_in
        "w1.units" -> R.string.w1_units
        "w1.usd" -> R.string.w1_usd
        "w3.title" -> R.string.w3_title
        else -> error("Unknown menu text: $key")
    },
)
