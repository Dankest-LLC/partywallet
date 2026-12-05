// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import SwiftUI
import WatchKit

enum BalanceRowLayout: Equatable {
    case stacked
    case inline
}

struct BalanceRowView: View {
    static let amountMinimumScale: CGFloat = 0.5

    let name: String
    let chainId: String
    let tick: String
    let tickerColor: String
    let amountCell: (primary: String, secondary: String?)
    let screenWidth: Double

    init(
        name: String,
        chainId: String,
        tick: String,
        tickerColor: String,
        amountCell: (primary: String, secondary: String?),
        screenWidth: Double = Double(WKInterfaceDevice.current().screenBounds.width)
    ) {
        self.name = name
        self.chainId = chainId
        self.tick = tick
        self.tickerColor = tickerColor
        self.amountCell = amountCell
        self.screenWidth = screenWidth
    }

    var layout: BalanceRowLayout {
        BalanceRowRules.stacksNameOverAmount(screenWidth: screenWidth) ? .stacked : .inline
    }

    var icon: BalanceRowIcon {
        BalanceRowIcon(chainId: chainId, tick: tick, tickerColor: tickerColor)
    }

    var body: BalanceRowContent {
        BalanceRowContent(name: name, amountCell: amountCell, layout: layout, icon: icon)
    }
}

struct BalanceRowContent: View {
    let name: String
    let amountCell: (primary: String, secondary: String?)
    let layout: BalanceRowLayout
    let icon: BalanceRowIcon

    var body: some View {
        HStack(spacing: 8) {
            icon
            switch layout {
            case .stacked:
                VStack(alignment: .leading, spacing: 2) {
                    nameAndTicker
                    amount.frame(maxWidth: .infinity, alignment: .trailing)
                }
            case .inline:
                nameAndTicker
                Spacer(minLength: 4)
                amount
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var nameAndTicker: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(name)
                .font(.system(size: 14, weight: .semibold))
                .lineLimit(1)
                .truncationMode(.tail)
            Text(icon.tick)
                .font(.system(size: 10))
                .foregroundStyle(icon.tokenColor)
                .lineLimit(1)
                .accessibilityHidden(true)
        }
    }

    private var amount: some View {
        VStack(alignment: .trailing, spacing: 0) {
            Text(amountCell.primary)
                .font(.system(size: 13, weight: .bold, design: .rounded))
                .monospacedDigit()
                .lineLimit(1)
                .minimumScaleFactor(BalanceRowView.amountMinimumScale)
            if let secondary = amountCell.secondary {
                Text(secondary)
                    .font(.caption2)
                    .lineLimit(1)
                    .minimumScaleFactor(BalanceRowView.amountMinimumScale)
            }
        }
    }
}

enum BalanceRowCoinRendering: Equatable {
    case complete
    case discOnly
}

struct BalanceRowIcon: View {
    let chainId: String
    let tick: String
    let tickerColor: String
    let rendering: BalanceRowCoinRendering

    init(
        chainId: String,
        tick: String,
        tickerColor: String,
        rendering: BalanceRowCoinRendering = .complete
    ) {
        self.chainId = chainId
        self.tick = tick
        self.tickerColor = tickerColor
        self.rendering = rendering
    }

    var size: Double { BalanceRowRules.iconPoints }

    var tokenColor: Color {
        let rgb = TokenGlyph.rgb(hex: tickerColor)
        return rgb.map { Color(red: $0.r, green: $0.g, blue: $0.b) } ?? .gray
    }

    var chainPipHueDegrees: Int {
        chainId.utf8.reduce(0) { ($0 * 31 + Int($1)) % 360 }
    }

    var body: some View {
        BalanceRowCoinRing(
            tick: tick,
            tickerColor: tickerColor,
            chainPipHueDegrees: chainPipHueDegrees,
            rendering: rendering
        )
        .accessibilityHidden(true)
    }
}

struct BalanceRowCoinRing: View {
    let tick: String
    let tickerColor: String
    let chainPipHueDegrees: Int
    let rendering: BalanceRowCoinRendering

    private var colors: (fill: Color, ring: Color) {
        guard let rgb = TokenGlyph.rgb(hex: tickerColor) else {
            return (.gray, .white.opacity(0.8))
        }
        return (
            Color(red: rgb.r, green: rgb.g, blue: rgb.b),
            Color(
                red: rgb.r + (1 - rgb.r) * 0.45,
                green: rgb.g + (1 - rgb.g) * 0.45,
                blue: rgb.b + (1 - rgb.b) * 0.45
            )
        )
    }

    var body: some View {
        let palette = colors
        ZStack {
            Circle().fill(palette.fill)
            if rendering == .complete {
                Circle()
                    .strokeBorder(palette.ring, lineWidth: BalanceRowRules.iconRingPoints)
                Text(TokenGlyph.letter(tick: tick))
                    .font(.system(
                        size: BalanceRowRules.iconPoints * 0.38,
                        weight: .black,
                        design: .rounded
                    ))
                    .foregroundStyle(.white)
            }
        }
        .overlay(alignment: .bottomTrailing) {
            if rendering == .complete {
                Circle()
                    .fill(Color(
                        hue: Double(chainPipHueDegrees) / 360,
                        saturation: 0.8,
                        brightness: 0.95
                    ))
                    .stroke(.black, lineWidth: 1)
                    .frame(
                        width: BalanceRowRules.chainPipPoints,
                        height: BalanceRowRules.chainPipPoints
                    )
            }
        }
        .frame(width: BalanceRowRules.iconPoints, height: BalanceRowRules.iconPoints)
        .shadow(
            color: rendering == .complete ? palette.ring.opacity(0.55) : .clear,
            radius: rendering == .complete ? 4 : 0
        )
    }
}
