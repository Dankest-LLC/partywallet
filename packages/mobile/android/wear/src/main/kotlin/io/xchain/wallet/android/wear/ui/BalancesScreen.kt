// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

package io.xchain.wallet.android.wear.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.itemsIndexed
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.foundation.rotary.RotaryScrollableDefaults
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.Text
import io.xchain.wallet.android.wear.R

@Composable
fun BalancesScreen(
    display: BalancesDisplay,
    onMenu: () -> Unit,
) = BalancesScreen(display, onMenu, null) { balancesText(it) }

@Composable
internal fun BalancesScreen(
    display: BalancesDisplay,
    onMenu: () -> Unit,
    onLineClick: ((Int) -> Unit)? = null,
    text: @Composable (String) -> String,
) {
    val state = rememberTransformingLazyColumnState()
    val resolvedLabelText = mutableMapOf<String, String>()
    for (line in display.lines) {
        val lineKey = line.key
        if (lineKey != null) resolvedLabelText[lineKey] = text(lineKey)

        val primaryKey = line.primary?.key
        if (primaryKey != null) {
            resolvedLabelText[primaryKey] = text(primaryKey)
            if (primaryKey == "state.hidden") {
                resolvedLabelText[SpokenLabels.HIDDEN_KEY] = text(SpokenLabels.HIDDEN_KEY)
            }
        }

        val secondaryKey = line.secondary?.key
        if (secondaryKey != null) resolvedLabelText[secondaryKey] = text(secondaryKey)
    }
    val labels = AccessibilityLabels.balanceLines(display, resolvedLabelText::getValue)
    val menu = text("w1.menu")
    ScreenScaffold(scrollState = state) { padding ->
        Column(
            modifier = Modifier.fillMaxSize().padding(padding),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                display.header?.let { header ->
                    Text(
                        resolved(header, text),
                        modifier = Modifier.weight(1f),
                        style = MaterialTheme.typography.titleMedium,
                    )
                }
                Button(
                    onClick = onMenu,
                    modifier = Modifier.semantics { contentDescription = menu },
                ) { Text("⚙") }
            }
            TransformingLazyColumn(
                modifier = Modifier.fillMaxWidth().weight(1f),
                state = state,
                rotaryScrollableBehavior = RotaryScrollableDefaults.behavior(state),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                itemsIndexed(display.lines) { index, line ->
                    BalanceLine(line, labels[index], onLineClick?.let { { it(index) } }, text)
                }
            }
        }
    }
}

@Composable
private fun BalanceLine(
    line: BalanceLine,
    label: String,
    onClick: (() -> Unit)?,
    text: @Composable (String) -> String,
) {
    if (line.name == null) {
        Text(
            text(requireNotNull(line.key)),
            Modifier.semantics(mergeDescendants = true) { contentDescription = label },
        )
        return
    }
    val clickModifier = if (onClick == null) Modifier else Modifier.clickable(onClick = onClick)
    Row(
        Modifier
            .fillMaxWidth()
            .then(clickModifier)
            .padding(vertical = 4.dp)
            .semantics(mergeDescendants = true) { contentDescription = label },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(line.name, Modifier.weight(1f))
        Column(horizontalAlignment = Alignment.End) {
            Text(resolved(requireNotNull(line.primary), text))
            line.secondary?.let { Text(resolved(it, text), style = MaterialTheme.typography.labelSmall) }
        }
    }
}

@Composable
private fun resolved(value: BalanceText, text: @Composable (String) -> String): String =
    value.text ?: text(requireNotNull(value.key))

@Composable
internal fun balancesText(key: String): String = stringResource(
    when (key) {
        "state.amountHidden" -> R.string.state_amount_hidden
        "state.balanceUnavailable" -> R.string.state_balance_unavailable
        "state.hidden" -> R.string.state_hidden
        "state.loading" -> R.string.state_loading
        "state.moreOnPhone" -> R.string.state_more_on_phone
        "state.watchDisabled" -> R.string.state_watch_disabled
        "w1.empty" -> R.string.w1_empty
        "w1.menu" -> R.string.w1_menu
        "w1.title" -> R.string.w1_title
        else -> error("Unknown balances text: $key")
    },
)
