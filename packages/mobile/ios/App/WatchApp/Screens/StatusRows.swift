import Foundation

struct WatchSnapshotDetails {
    let walletName: String
    let networkName: String

    static var current: WatchSnapshotDetails {
        let fallback = WatchSnapshotDetails(
            walletName: NSLocalizedString("about.wallet", comment: ""),
            networkName: "-"
        )
        guard let root = FileManager.default.urls(
            for: .applicationSupportDirectory,
            in: .userDomainMask
        ).first else { return fallback }
        let directory = root.appendingPathComponent("WatchApp/snapshots", isDirectory: true)
        guard let data = SnapshotFile(directory: directory).load(),
              let snapshot = try? JSONDecoder().decode(Snapshot.self, from: data) else {
            return fallback
        }
        return WatchSnapshotDetails(
            walletName: snapshot.walletName,
            networkName: snapshot.network.kind.capitalized
        )
    }
}

enum StatusRows {
    static let titleKey = "w1.about"

    enum Value: Equatable {
        case flag(Bool)
        case age(balancesAt: Int64)
        case none
        case session(locked: Bool)
        case sessionUnknown
    }

    struct Row: Equatable {
        let labelKey: String
        let value: Value
    }

    static func rows(
        reachable: Bool,
        balancesAt: Int64?,
        session: String?
    ) -> [Row] {
        let lastSync: Value = balancesAt.map { .age(balancesAt: $0) } ?? .none
        let sessionValue: Value

        if reachable, session == "unlocked" {
            sessionValue = .session(locked: false)
        } else if reachable, session == "locked" {
            sessionValue = .session(locked: true)
        } else {
            sessionValue = .sessionUnknown
        }

        return [
            Row(labelKey: "state.phoneReachable", value: .flag(reachable)),
            Row(labelKey: "state.lastSync", value: lastSync),
            Row(labelKey: "state.session", value: sessionValue),
        ]
    }

    static func valueKey(_ value: Value) -> String? {
        if value == .sessionUnknown {
            return "state.sessionUnknown"
        }
        return nil
    }
}
