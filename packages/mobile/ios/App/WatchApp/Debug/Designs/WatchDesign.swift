// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

#if DEBUG
import SwiftUI

@MainActor
protocol WatchDesign {
    func view(screen: String, model: RootViewModel) -> AnyView?
}

@MainActor
enum WatchDesignRegistry {
    static func design(number: Int) -> (any WatchDesign)? {
        switch number {
        case 1: Design1()
        case 2: Design2()
        case 3: Design3()
        case 4: Design4()
        case 5: Design5()
        case 9: Design9()
        default: nil
        }
    }

    static func view(number: Int, screen: String, model: RootViewModel) -> AnyView? {
        design(number: number)?.view(screen: screen, model: model)
    }
}
#endif
