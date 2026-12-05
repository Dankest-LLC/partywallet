// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import SwiftUI
import XCTest
@testable import WatchApp

@MainActor
final class StatusScreenTests: XCTestCase {
    private func screen(reachable: Bool = true, session: String? = "unlocked") -> StatusScreen {
        StatusScreen(
            reachable: reachable,
            balancesAt: 1_700_000_000_000,
            session: session,
            hideAmounts: false,
            appVersion: "1.2.3",
            walletName: "Daily wallet",
            networkName: "Mainnet",
            onToggleHideAmounts: { _ in }
        )
    }

    func testRowsCarryTheThreePhoneStates() {
        let rows = screen().rows
        XCTAssertEqual(
            rows.map(\.labelKey),
            ["state.phoneReachable", "state.lastSync", "state.session"]
        )
        XCTAssertEqual(rows[0].value, .flag(true))
        XCTAssertEqual(rows[1].value, .age(balancesAt: 1_700_000_000_000))
        XCTAssertEqual(rows[2].value, .session(locked: false))
    }

    func testUnreachablePhoneHidesSessionState() {
        XCTAssertEqual(screen(reachable: false).rows[2].value, .sessionUnknown)
    }

    func testAboutIdentityIncludesLogoAppVersionWalletAndNetwork() {
        let view = screen()
        let content = renderedContent(in: view.body)

        XCTAssertEqual(StatusScreen.logoName, "XChainLogo")
        XCTAssertEqual(StatusScreen.appNameKey, "about.appName")
        XCTAssertEqual(view.appVersion, "1.2.3")
        XCTAssertEqual(view.walletName, "Daily wallet")
        XCTAssertEqual(view.networkName, "Mainnet")
        XCTAssertTrue(content.strings.contains("XChainLogo"))
        XCTAssertTrue(content.strings.contains("about.appName"))
        XCTAssertTrue(content.strings.contains("state.version"))
        XCTAssertTrue(content.strings.contains("about.wallet"))
        XCTAssertTrue(content.strings.contains("about.network"))
    }

    func testValueTextForFixedStates() {
        let view = screen()
        XCTAssertEqual(view.text(.none), "-")
        XCTAssertEqual(view.text(.session(locked: true)), "Locked")
    }

    private func renderedContent(in value: Any) -> (strings: Set<String>, typeNames: Set<String>) {
        var strings = Set<String>()
        var typeNames = Set<String>()
        var visited = Set<ObjectIdentifier>()

        func visit(_ value: Any, depth: Int) {
            guard depth < 50 else { return }
            typeNames.insert(String(reflecting: type(of: value)))
            if let string = value as? String { strings.insert(string) }

            let mirror = Mirror(reflecting: value)
            if mirror.displayStyle == .class {
                let identifier = ObjectIdentifier(value as AnyObject)
                guard visited.insert(identifier).inserted else { return }
            }
            for child in mirror.children { visit(child.value, depth: depth + 1) }
        }

        visit(value, depth: 0)
        return (strings, typeNames)
    }
}
