// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import XCTest
@testable import WatchApp

@MainActor
final class Design5CoverageTests: XCTestCase {
    func testDesign5ReturnsAViewForEveryGalleryScreen() throws {
        let design = try XCTUnwrap(WatchDesignRegistry.design(number: 5))

        for screen in WatchGalleryFixture.screenNames.sorted() {
            let model = WatchGalleryFixture.model(for: screen)
            XCTAssertNotNil(design.view(screen: screen, model: model), screen)
        }
    }

    func testDesign5RejectsAnUnknownScreenInsteadOfWrappingAnEmptyView() throws {
        let design = try XCTUnwrap(WatchDesignRegistry.design(number: 5))
        let model = WatchGalleryFixture.model(for: "balances-fiat")

        XCTAssertNil(design.view(screen: "missing-screen", model: model))
    }

    func testDesign5QRUsesTwoModuleQuietZoneAcrossTheFullSquare() {
        XCTAssertEqual(Design5QR.quietZoneModules, 2)
        XCTAssertEqual(
            Design5QR.moduleSide(qrSize: 45, canvasSide: 196),
            4,
            accuracy: .ulpOfOne
        )
    }

    func testDesign5BalanceListMasksEveryAmount() throws {
        let snapshot = try XCTUnwrap(WatchGalleryFixture.model(for: "hidden-amounts").snapshot)

        for row in snapshot.rows {
            XCTAssertEqual(
                Design5BalanceList.amountText(for: row, mode: .fiat, hiddenAmounts: true),
                "••••"
            )
        }
    }

    func testDesign5SharedPartsAreReusableFromOtherDesigns() throws {
        let snapshot = try XCTUnwrap(WatchGalleryFixture.model(for: "balances-fiat").snapshot)
        let row = try XCTUnwrap(snapshot.rows.first)
        let ink = Design5Ink(hex: row.tickerColor)

        _ = Design5Coin(row: row, imageData: nil, diameter: 40, muted: false)
        _ = Design5Glow(color: ink.glow, strength: 0.5)
        _ = Design5Rail(count: snapshot.rows.count, ink: ink.glow)
        _ = Design5BalanceList(snapshot: snapshot, mode: .fiat)
        _ = Design5PhoneButton()
        _ = Design5StatusRow(label: "Phone", value: "Connected")
        _ = Design5Family.symbol("incomingReceipts")
        _ = Design5CompactLabelStyle()
    }
}
