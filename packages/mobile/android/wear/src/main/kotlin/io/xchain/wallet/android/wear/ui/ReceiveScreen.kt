// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

package io.xchain.wallet.android.wear.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.pager.VerticalPager
import androidx.wear.compose.foundation.pager.rememberPagerState
import androidx.wear.compose.material3.LocalTextStyle
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import io.xchain.wallet.android.wear.R
import io.xchain.wallet.android.wear.data.SnapshotReceive

@Composable
fun ReceiveScreen(receive: List<SnapshotReceive>) =
    ReceiveScreen(receive, stringResource(R.string.w6_empty))

@Composable
internal fun ReceiveScreen(receive: List<SnapshotReceive>, emptyText: String) {
    val pages = remember(receive) { receive.filter { it.address.isNotBlank() } }
    if (pages.isEmpty()) {
        Column(
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) { Text(emptyText, textAlign = TextAlign.Center) }
        return
    }

    val state = rememberPagerState(pageCount = pages::size)
    VerticalPager(state = state, key = { pages[it].chainId }) { page ->
        val item = pages[page]
        Column(
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(TokenGlyph.letter(item.label))
            Text(item.label)
            // PartyWallet fork seam: Fit the QR and address inside the circle on round screens (192 dp and up).
            val fit = roundReceiveFit()
            Qr(item.qr, Modifier.size(fit.qr))
            Text(
                item.address,
                Modifier.padding(horizontal = fit.inset),
                textAlign = TextAlign.Center,
                style = if (fit.compact) MaterialTheme.typography.bodyExtraSmall else LocalTextStyle.current,
            )
        }
    }
}

private class ReceiveFit(val qr: Dp, val inset: Dp, val compact: Boolean)

@Composable
private fun roundReceiveFit(): ReceiveFit {
    val configuration = LocalConfiguration.current
    if (!configuration.isScreenRound) return ReceiveFit(QR_SIZE, 0.dp, compact = false)
    val width = configuration.screenWidthDp
    return ReceiveFit(minOf(QR_SIZE, (width * ROUND_QR_SHARE).dp), (width * ROUND_ADDRESS_INSET).dp, compact = true)
}

private val QR_SIZE = 112.dp
private const val ROUND_QR_SHARE = 0.42f
private const val ROUND_ADDRESS_INSET = 0.15f
