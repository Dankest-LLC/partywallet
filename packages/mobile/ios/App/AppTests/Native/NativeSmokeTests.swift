// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import XCTest
@testable import App

final class NativeSmokeTests: XCTestCase {
    func testHarnessRuns() {}

    // PartyWallet fork seam: Pin native intake to the seven PartyWallet schemes.
    func testLinkInboxAcceptsExactlyPartyWalletSchemesWithoutRewriting() {
        let schemes = [
            "partywallet", "counterparty", "dogeparty", "freewallet", "dogewallet",
            "bitcoin", "dogecoin",
        ]

        for scheme in schemes {
            let raw = "\(scheme)://balances?account=Daily%20Wallet"
            XCTAssertEqual(XChainLinkInbox.accept(raw), raw)
        }
        XCTAssertEqual(
            XChainLinkInbox.accept("PaRtYwAlLeT://balances?account=Daily%20Wallet"),
            "PaRtYwAlLeT://balances?account=Daily%20Wallet"
        )
        XCTAssertNil(XChainLinkInbox.accept("xchain://balances"))
        XCTAssertNil(XChainLinkInbox.accept("litecoin:ltc1example?amount=1"))
    }
}
