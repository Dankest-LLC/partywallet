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
}
