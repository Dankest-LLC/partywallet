// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import SwiftUI

struct BalancesCoinIcon: View {
    let row: SnapshotRow
    let diameter: CGFloat

    var body: some View {
        let rgb = TokenGlyph.rgb(hex: row.tickerColor)
        let color = rgb.map { Color(red: $0.r, green: $0.g, blue: $0.b) } ?? .gray
        ZStack {
            Circle().fill(color.gradient)
            Circle().fill(.black.opacity(0.2)).padding(diameter * 0.1)
            Text(TokenGlyph.letter(tick: row.tick))
                .font(.system(size: diameter * 0.38, weight: .black, design: .rounded))
                .foregroundStyle(.white)
        }
        .frame(width: diameter, height: diameter)
        .accessibilityHidden(true)
    }
}

struct BalancesCoinStrip: View {
    let rows: [BalancesScreenRow]
    let selectedIndex: Int
    let select: (Int) -> Void

    var visibleIndices: [Int] {
        BalancesModeRules.stripWindow(index: selectedIndex, count: rows.count, width: 7)
    }

    var body: some View {
        HStack(spacing: 8) {
            ForEach(visibleIndices, id: \.self) { index in
                let selected = index == selectedIndex
                Button {
                    select(index)
                } label: {
                    BalancesCoinIcon(
                        row: rows[index].row,
                        diameter: selected ? 28 : 22
                    )
                    .overlay {
                        if selected {
                            Circle()
                                .stroke(.white, lineWidth: 2)
                                .padding(-3)
                        }
                    }
                    .frame(width: 32, height: 32)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text(verbatim: rows[index].row.displayName))
                .accessibilityAddTraits(selected ? .isSelected : [])
            }
        }
        .animation(.easeInOut(duration: 0.18), value: visibleIndices)
    }
}
