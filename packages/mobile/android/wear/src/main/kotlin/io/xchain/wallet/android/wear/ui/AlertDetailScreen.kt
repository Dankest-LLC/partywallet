// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

package io.xchain.wallet.android.wear.ui

import android.app.Activity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.itemsIndexed
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import io.xchain.wallet.android.wear.R
import io.xchain.wallet.android.wear.sync.WatchRequestActions
import java.text.DateFormat
import java.util.Date
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun AlertDetailScreen(
    alert: AlertDisplay?,
    request: RequestDisplay?,
    onOpenOnPhone: () -> Unit,
) {
    val context = LocalContext.current
    val actions = remember(context) { WatchRequestActions(context) }
    val scope = rememberCoroutineScope()
    AlertDetailScreen(
        alert,
        request,
        onOpenOnPhone = {
            if (request == null) onOpenOnPhone()
            else scope.launch { actions.openCurrentOnPhone() }
        },
        text = ::alertDetailText,
        dismissLabel = alertDetailText("w4.dismiss"),
        formatAt = {
            DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT)
                .format(Date(it))
        },
        onDismissRequest = {
            scope.launch {
                if (actions.dismissCurrent()) (context as? Activity)?.recreate()
            }
        },
    )
}

@Composable
internal fun AlertDetailScreen(
    alert: AlertDisplay?,
    request: RequestDisplay?,
    onOpenOnPhone: () -> Unit,
    text: @Composable (String) -> String,
    onDismissRequest: () -> Unit = {},
    dismissLabel: String = "Dismiss",
    formatAt: (Long) -> String,
) {
    var confirmationGeneration by remember { mutableIntStateOf(0) }
    var confirmationVisible by remember { mutableStateOf(false) }
    LaunchedEffect(confirmationGeneration) {
        if (confirmationGeneration == 0) return@LaunchedEffect
        delay(OPEN_CONFIRMATION_MS)
        confirmationVisible = false
    }
    val family = alert?.family ?: "request"
    val requestText = request?.lines
        ?.flatMap { line -> listOfNotNull(line.label?.key, line.value.key) }
        ?.distinct()
        ?.associateWith { key -> text(key) }
        .orEmpty()
    TransformingLazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 24.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        item {
            Text(
                familyGlyph(family),
                modifier = Modifier.semantics {
                    contentDescription = AlertFamilyIcon.phoneIcon(family)
                },
            )
        }
        if (alert == null) {
            item { Text(text("w4.title")) }
        } else {
            val time = formatAt(alert.at)
            item {
                Column(
                    modifier = Modifier.semantics(mergeDescendants = true) {
                        contentDescription = AccessibilityLabels.alertDetail(alert, time)
                    },
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(alert.title)
                    alert.body?.let { Text(it) }
                    Text(time)
                }
            }
        }
        request?.let { display ->
            val labels = AccessibilityLabels.requestLines(display, requestText::getValue, formatAt)
            itemsIndexed(display.lines) { index, line ->
                Column(
                    modifier = Modifier.semantics(mergeDescendants = true) {
                        contentDescription = labels[index]
                    },
                ) {
                    line.label?.let {
                        Text(resolve(it, text, formatAt), style = MaterialTheme.typography.labelSmall)
                    }
                    Text(resolve(line.value, text, formatAt))
                }
            }
        }
        item {
            Button(
                onClick = {
                    onOpenOnPhone()
                    confirmationGeneration += 1
                    confirmationVisible = true
                },
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(text("w4.openOnPhone"))
            }
        }
        if (confirmationVisible) {
            item { Text(text("w4.checkYourPhone")) }
        }
        if (request != null) {
            item {
                Button(onClick = onDismissRequest, modifier = Modifier.fillMaxWidth()) {
                    Text(dismissLabel)
                }
            }
        }
    }
}

@Composable
private fun resolve(
    value: AlertDisplayValue,
    text: @Composable (String) -> String,
    formatAt: (Long) -> String,
): String = value.text ?: value.at?.let(formatAt) ?: text(requireNotNull(value.key))

internal fun familyGlyph(family: String?): String = when (AlertFamilyIcon.phoneIcon(family)) {
    "SendIcon" -> "↗"
    "DownloadIcon" -> "↓"
    "ClockIcon" -> "◷"
    "MessageIcon" -> "✉"
    "ListIcon" -> "≡"
    "CoinsIcon" -> "\$"
    "TokenIcon" -> "○"
    "LineChartIcon" -> "⌁"
    "DocumentIcon" -> "▤"
    else -> "●"
}

@Composable
private fun alertDetailText(key: String): String = stringResource(
    when (key) {
        "w4.title" -> R.string.w4_title
        "w4.openOnPhone" -> R.string.w4_open_on_phone
        "w4.checkYourPhone" -> R.string.w4_check_your_phone
        "w4.dismiss" -> R.string.w4_dismiss
        "w4.requestSentence" -> R.string.w4_request_sentence
        "w4.requestAmount" -> R.string.w4_request_amount
        "w4.requestExpired" -> R.string.w4_request_expired
        "w4.requestExpiry" -> R.string.w4_request_expiry
        else -> error("Unknown alert detail text: $key")
    },
)

private const val OPEN_CONFIRMATION_MS = 3_000L
