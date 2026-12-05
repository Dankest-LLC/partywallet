// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import SwiftUI

struct BalancesCoinStrip: View {
    private static let slotWidth: CGFloat = 32
    private static let slotSpacing: CGFloat = 10

    let rows: [BalancesScreenRow]
    let selectedIndex: Int
    let select: (Int) -> Void

    var visibleIndices: [Int] {
        BalancesModeRules.stripWindow(index: selectedIndex, count: rows.count, width: 5)
    }

    var body: some View {
        GeometryReader { proxy in
            ZStack {
                Color.black.opacity(0.72)
                ForEach(Array(visibleIndices.enumerated()), id: \.offset) { item in
                    let index = item.element
                    let selected = index == selectedIndex
                    Button {
                        select(index)
                    } label: {
                        CoinArt(
                            tick: rows[index].row.tick,
                            tickerColor: rows[index].row.tickerColor,
                            diameter: selected ? 28 : 22
                        )
                        .overlay {
                            if selected {
                                Circle()
                                    .stroke(.white, lineWidth: 2)
                                    .padding(-3)
                            }
                        }
                        .frame(width: Self.slotWidth, height: 32)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(Text(verbatim: rows[index].row.displayName))
                    .accessibilityAddTraits(selected ? .isSelected : [])
                    .position(
                        x: CGFloat(BalancesModeRules.stripSlotX(
                            slot: item.offset,
                            selected: selectedSlot,
                            visible: visibleIndices.count,
                            slotWidth: Double(Self.slotWidth),
                            slotSpacing: Double(Self.slotSpacing),
                            screenWidth: Double(proxy.size.width)
                        )),
                        y: proxy.size.height / 2
                    )
                }
            }
        }
        .animation(.easeInOut(duration: 0.18), value: visibleIndices)
    }

    private var selectedSlot: Int {
        visibleIndices.firstIndex(of: selectedIndex) ?? 0
    }
}
