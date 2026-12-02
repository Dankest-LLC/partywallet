// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import SwiftUI

struct WatchMenuScreen: View {
    let mode: WatchUnitsMode
    let isTestNetwork: Bool
    let unreadCount: Int
    let waitingCount: Int
    let setMode: (WatchUnitsMode) -> Void
    let open: (WatchScreen) -> Void

    var body: some View {
        List {
            routeButton("w1.receive", destination: .receive)
            countButton("w3.title", count: unreadCount, destination: .alerts)
            if waitingCount > 0 {
                countButton("w1.requests", count: waitingCount, destination: .alertDetail)
            }
            Text("w1.showAmountsIn")
                .accessibilityLabel(Text(verbatim: controlLabel("w1.showAmountsIn")))
            choiceButton("w1.units", mode: .units)
            choiceButton("w1.usd", mode: .fiat)
                .disabled(!canSelect(.fiat))
            if isTestNetwork {
                Text("w1.noUsdTestNetworks")
                    .font(.caption2)
                    .accessibilityLabel(Text(verbatim: controlLabel("w1.noUsdTestNetworks")))
            }
            routeButton("state.status", destination: .status)
        }
        .navigationTitle("w1.menu")
    }

    func controlLabel(_ key: String) -> String {
        AccessibilityLabels.control(key, text: localized)
    }

    func countLabel(_ key: String, count: Int) -> String {
        AccessibilityLabels.labeled(
            key,
            value: String(count),
            localized: true,
            text: localized
        )
    }

    func select(_ newMode: WatchUnitsMode) {
        guard newMode != mode else { return }
        guard canSelect(newMode) else { return }
        setMode(newMode)
    }

    func canSelect(_ newMode: WatchUnitsMode) -> Bool {
        newMode != .fiat || !isTestNetwork
    }

    func routeButton(_ key: String, destination: WatchScreen) -> some View {
        Button { open(destination) } label: {
            Text(LocalizedStringKey(key))
        }
        .accessibilityLabel(Text(verbatim: controlLabel(key)))
    }

    func countButton(_ key: String, count: Int, destination: WatchScreen) -> some View {
        Button { open(destination) } label: {
            HStack {
                Text(LocalizedStringKey(key))
                Spacer()
                Text(verbatim: String(count))
            }
        }
        .accessibilityLabel(Text(verbatim: countLabel(key, count: count)))
    }

    func choiceButton(_ key: String, mode choice: WatchUnitsMode) -> some View {
        Button { select(choice) } label: {
            HStack {
                Text(LocalizedStringKey(key))
                Spacer()
                if mode == choice {
                    Image(systemName: "checkmark")
                }
            }
        }
        .accessibilityLabel(Text(verbatim: controlLabel(key)))
        .accessibilityAddTraits(mode == choice ? .isSelected : [])
    }

    private func localized(_ key: String) -> String {
        NSLocalizedString(key, comment: "")
    }
}
