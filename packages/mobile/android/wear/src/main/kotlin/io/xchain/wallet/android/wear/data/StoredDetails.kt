// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

package io.xchain.wallet.android.wear.data

import java.io.File
import kotlinx.serialization.json.Json

object StoredDetails {
    fun read(filesDir: File): Map<String, Detail> =
        File(filesDir, "watch/details").listFiles()
            ?.filter(File::isFile)
            ?.mapNotNull { file ->
                runCatching { Json.decodeFromString<Detail>(file.readText()) }
                    .getOrNull()
                    ?.let { file.name to it }
            }
            ?.toMap()
            .orEmpty()

    fun artwork(filesDir: File): (String) -> ByteArray? =
        ImageCache(File(filesDir, "watch/images"))::data
}
