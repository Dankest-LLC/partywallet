// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import XCTest
@testable import WatchApp

@MainActor
final class Design14CoverageTests: XCTestCase {
    func testDesign14ReturnsAViewForEveryGalleryScreen() throws {
        let design = try XCTUnwrap(WatchDesignRegistry.design(number: 14))

        for screen in WatchGalleryFixture.screenNames.sorted() {
            XCTAssertNotNil(
                design.view(screen: screen, model: WatchGalleryFixture.model(for: screen)),
                screen
            )
        }
    }
}
