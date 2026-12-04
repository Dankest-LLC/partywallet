// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import CoreGraphics
import Foundation
import SwiftUI
import XCTest
@testable import WatchApp

@MainActor
final class WatchDesignRegistryTests: XCTestCase {
    func testLaunchArgumentsSelectDesign9ForMenu() throws {
        let arguments = [
            "WatchApp",
            "-WatchGalleryScreen", "menu",
            "-WatchGalleryDesign", "9",
        ]

        let screen = try XCTUnwrap(WatchGalleryLaunch.screenName(arguments: arguments))
        XCTAssertEqual(screen, "menu")
        let number = WatchGalleryLaunch.designNumber(arguments: arguments)
        XCTAssertEqual(number, 9)
        XCTAssertTrue(try XCTUnwrap(WatchDesignRegistry.design(number: number)) is Design9)

        let size = CGSize(width: 205, height: 251)
        let selected = try XCTUnwrap(WatchRender.image(
            WatchGalleryLaunch(screen: screen, designNumber: number),
            size: size
        ))
        let production = try XCTUnwrap(WatchRender.image(
            WatchGalleryLaunch(screen: screen, designNumber: 0),
            size: size
        ))

        XCTAssertNotEqual(
            pixelData(selected),
            pixelData(production),
            "WatchGalleryLaunch.body ignored the selected Design9 view"
        )
    }

    func testDesign9ImplementsEveryGalleryScreen() throws {
        let design = try XCTUnwrap(WatchDesignRegistry.design(number: 9))

        for screen in WatchGalleryFixture.screenNames.sorted() {
            let model = WatchGalleryFixture.model(for: screen)
            XCTAssertNotNil(design.view(screen: screen, model: model), screen)
        }
    }

    func testStubDesignsFallBackForEveryGalleryScreen() throws {
        for number in 1 ... 5 {
            let design = try XCTUnwrap(WatchDesignRegistry.design(number: number))
            for screen in WatchGalleryFixture.screenNames.sorted() {
                let model = WatchGalleryFixture.model(for: screen)
                XCTAssertNil(
                    design.view(screen: screen, model: model),
                    "Design \(number) unexpectedly implemented \(screen)"
                )
            }
        }
    }

    func testMissingInvalidAndUnknownDesignNumbersUseProductionDesign() {
        XCTAssertEqual(WatchGalleryLaunch.designNumber(arguments: []), 0)
        XCTAssertEqual(WatchGalleryLaunch.designNumber(arguments: [
            "WatchApp", "-WatchGalleryDesign",
        ]), 0)
        XCTAssertEqual(WatchGalleryLaunch.designNumber(arguments: [
            "WatchApp", "-WatchGalleryDesign", "invalid",
        ]), 0)
        XCTAssertEqual(WatchGalleryLaunch.designNumber(arguments: [
            "WatchApp", "-WatchGalleryDesign", "6",
        ]), 0)
        XCTAssertNil(WatchDesignRegistry.design(number: 0))
    }

    private func pixelData(_ image: CGImage) -> Data? {
        image.dataProvider?.data as Data?
    }
}
