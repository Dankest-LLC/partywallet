// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import XCTest
@testable import WatchApp

@MainActor
final class BalancesModeRulesTests: XCTestCase {
    func testStepClampsAtBothEndsAndMovesInTheMiddle() {
        XCTAssertEqual(BalancesModeRules.step(index: 0, count: 50, delta: -1), 0)
        XCTAssertEqual(BalancesModeRules.step(index: 49, count: 50, delta: 1), 49)
        XCTAssertEqual(BalancesModeRules.step(index: 24, count: 50, delta: 1), 25)
        XCTAssertEqual(BalancesModeRules.step(index: 24, count: 50, delta: -1), 23)
    }

    func testCrownUpMeansNextCoin() {
        XCTAssertEqual(BalancesCoinMode.crownStep, 1)
        XCTAssertEqual(BalancesModeRules.step(index: 5, count: 50, delta: 1), 6)
    }

    func testStripWindowAcrossFiftyCoins() {
        XCTAssertEqual(BalancesModeRules.stripWindow(index: 0, count: 50), Array(0...6))
        XCTAssertEqual(BalancesModeRules.stripWindow(index: 25, count: 50), Array(22...28))
        XCTAssertEqual(BalancesModeRules.stripWindow(index: 49, count: 50), Array(43...49))
    }

    func testStripWindowShowsAllThreeCoins() {
        XCTAssertEqual(BalancesModeRules.stripWindow(index: 0, count: 3), [0, 1, 2])
        XCTAssertEqual(BalancesModeRules.stripWindow(index: 1, count: 3), [0, 1, 2])
        XCTAssertEqual(BalancesModeRules.stripWindow(index: 2, count: 3), [0, 1, 2])
    }

    func testKeepYourPlaceRoundTrip() {
        let coin = BalancesModeRules.coinIndex(forListPosition: 17, count: 50)
        XCTAssertEqual(coin, 17)
        XCTAssertEqual(BalancesModeRules.listPosition(forCoin: coin), 17)
    }
}
