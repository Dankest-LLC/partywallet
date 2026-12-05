// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import Observation

enum BalancesModeRules: Equatable {
    case list
    case coin

    static func step(index: Int, count: Int, delta: Int) -> Int {
        guard count > 0 else { return 0 }
        return min(max(index + delta, 0), count - 1)
    }

    static func stripWindow(index: Int, count: Int, width: Int = 7) -> [Int] {
        guard count > 0, width > 0 else { return [] }
        let visibleCount = min(count, width)
        let safeIndex = min(max(index, 0), count - 1)
        let start = min(max(safeIndex - visibleCount / 2, 0), count - visibleCount)
        return Array(start..<(start + visibleCount))
    }

    static func coinIndex(forListPosition position: Int?, count: Int) -> Int {
        guard count > 0 else { return 0 }
        return min(max(position ?? 0, 0), count - 1)
    }

    static func listPosition(forCoin index: Int) -> Int {
        max(index, 0)
    }
}

@Observable
final class BalancesModeModel {
    var mode: BalancesModeRules
    var selectedCoinIndex: Int
    var listCrownDetent: Int
    var coinCrownDetent: Int
    var listScrollTarget: Int?

    init(
        mode: BalancesModeRules = .list,
        selectedCoinIndex: Int = 0,
        listCrownDetent: Int = 0,
        coinCrownDetent: Int = 0,
        listScrollTarget: Int? = nil
    ) {
        self.mode = mode
        self.selectedCoinIndex = selectedCoinIndex
        self.listCrownDetent = listCrownDetent
        self.coinCrownDetent = coinCrownDetent
        self.listScrollTarget = listScrollTarget
    }
}
