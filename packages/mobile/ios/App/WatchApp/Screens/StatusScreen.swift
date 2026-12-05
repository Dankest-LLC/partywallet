// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import SwiftUI

struct StatusScreen: View {
    static let logoName = "XChainLogo"
    static let appNameKey = "about.appName"

    let reachable: Bool
    let balancesAt: Int64?
    let session: String?
    let appVersion: String
    let walletName: String
    let networkName: String

    init(
        reachable: Bool,
        balancesAt: Int64?,
        session: String?,
        hideAmounts: Bool,
        appVersion: String,
        walletName: String? = nil,
        networkName: String? = nil,
        onToggleHideAmounts: @escaping (Bool) -> Void
    ) {
        let details = WatchSnapshotDetails.current
        self.reachable = reachable
        self.balancesAt = balancesAt
        self.session = session
        self.appVersion = appVersion
        self.walletName = walletName ?? details.walletName
        self.networkName = networkName ?? details.networkName
    }

    var rows: [StatusRows.Row] {
        StatusRows.rows(
            reachable: reachable,
            balancesAt: balancesAt,
            session: session
        )
    }

    var body: some View {
        ScrollView {
            content
        }
        .scrollIndicators(.hidden)
    }

    var content: some View {
        VStack(spacing: 7) {
            Image(Self.logoName)
                .resizable()
                .scaledToFit()
                .frame(maxWidth: .infinity)
            Text(LocalizedStringKey(Self.appNameKey))
                .font(.system(size: 17, weight: .bold))
            StatusDetailRow(labelKey: "state.version", value: appVersion)
            StatusDetailRow(labelKey: "about.wallet", value: walletName)
            StatusDetailRow(labelKey: "about.network", value: networkName)
            ForEach(rows, id: \.labelKey) { row in
                StatusDetailRow(labelKey: row.labelKey, value: text(row.value))
            }
        }
        .padding(.horizontal, 8)
    }

    func text(_ value: StatusRows.Value) -> String {
        switch value {
        case .flag(let on): return on ? "Yes" : "No"
        case .age(let at):
            return Date(timeIntervalSince1970: TimeInterval(at) / 1_000)
                .formatted(.relative(presentation: .numeric))
        case .none: return "-"
        case .session(let locked): return locked ? "Locked" : "Unlocked"
        case .sessionUnknown: return String(localized: "state.sessionUnknown")
        }
    }
}

struct StatusDetailRow: View {
    let labelKey: String
    let value: String

    var body: some View {
        HStack {
            Text(LocalizedStringKey(labelKey))
                .foregroundStyle(.secondary)
            Spacer()
            Text(value)
                .fontWeight(.semibold)
        }
        .font(.system(size: 12, design: .rounded))
        .padding(.horizontal, 8)
        .padding(.vertical, 5)
        .background(Color.white.opacity(0.055), in: Capsule())
    }
}
