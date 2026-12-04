// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

#if DEBUG
import SwiftUI
import UIKit

enum D14Mode {
    case list
    case coins
}

struct D14ModeChip: View {
    let mode: D14Mode

    private var label: String {
        mode == .coins ? "List" : "Coins"
    }

    private var symbol: String {
        mode == .coins ? "list.bullet" : "circle.grid.3x3.fill"
    }

    var body: some View {
        Label(label, systemImage: symbol)
            .font(.system(size: 10, weight: .bold, design: .rounded))
            .foregroundStyle(.white.opacity(0.9))
            .padding(.horizontal, 8)
            .padding(.vertical, 5)
            .background(Color.white.opacity(0.12), in: Capsule())
    }
}

struct D14BalanceList: View {
    let snapshot: Snapshot?
    let mode: WatchUnitsMode

    private var total: String {
        guard snapshot?.hidden != true else { return "••••" }
        guard let snapshot else { return "" }
        return mode == .fiat ? snapshot.totals.fiatText : snapshot.totals.unitsText
    }

    var body: some View {
        ScrollView {
            LazyVStack(spacing: 5) {
                HStack(alignment: .top, spacing: 6) {
                    VStack(alignment: .leading, spacing: 0) {
                        Text(snapshot?.walletName ?? "Wallet")
                            .font(.system(size: 11, weight: .semibold, design: .rounded))
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                        Text(total)
                            .font(.system(size: 20, weight: .heavy, design: .rounded))
                            .monospacedDigit()
                            .lineLimit(1)
                            .minimumScaleFactor(0.58)
                    }
                    Spacer(minLength: 3)
                    D14ModeChip(mode: .list)
                }
                .padding(.bottom, 2)

                ForEach(snapshot?.rows ?? [], id: \.id) { row in
                    D14BalanceRow(
                        row: row,
                        mode: mode,
                        hidden: snapshot?.hidden == true
                    )
                }

                if snapshot?.capped == true {
                    Label("More on phone", systemImage: "iphone")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(.secondary)
                        .padding(.top, 3)
                }
            }
            .padding(.horizontal, 7)
            .padding(.bottom, 8)
        }
        .scrollIndicators(.visible)
    }
}

struct D14BalanceRow: View {
    let row: SnapshotRow
    let mode: WatchUnitsMode
    let hidden: Bool

    private var amount: String {
        guard !hidden else { return "••••" }
        return mode == .fiat ? row.fiatText : row.amountText
    }

    var body: some View {
        let ink = D14Ink(hex: row.tickerColor)
        HStack(spacing: 8) {
            D14Coin(row: row, imageData: nil, diameter: 34, muted: false)
            VStack(alignment: .leading, spacing: 0) {
                Text(row.displayName).font(.system(size: 14, weight: .semibold))
                Text(row.tick).font(.system(size: 10)).foregroundStyle(ink.glow)
            }
            Spacer(minLength: 4)
            Text(amount)
                .font(.system(size: 13, weight: .bold, design: .rounded))
                .monospacedDigit().lineLimit(1).minimumScaleFactor(0.65)
        }
        .padding(.vertical, 2)
    }
}

struct D14CoinFocus: View {
    let snapshot: Snapshot?
    let mode: WatchUnitsMode
    @State private var currentIndex: Int

    init(snapshot: Snapshot?, mode: WatchUnitsMode, startIndex: Int) {
        self.snapshot = snapshot
        self.mode = mode
        _currentIndex = State(initialValue: startIndex)
    }

    private var rows: [SnapshotRow] {
        snapshot?.rows ?? []
    }

    private var selectedIndex: Int {
        min(max(currentIndex, 0), max(rows.count - 1, 0))
    }

    private var selectedRow: SnapshotRow? {
        rows.indices.contains(selectedIndex) ? rows[selectedIndex] : nil
    }

    private var amount: String {
        guard snapshot?.hidden != true else { return "••••" }
        guard let selectedRow else { return "" }
        return mode == .fiat ? selectedRow.fiatText : selectedRow.amountText
    }

    var body: some View {
        GeometryReader { proxy in
            let ink = D14Ink(hex: selectedRow?.tickerColor ?? "#F7931A")
            ZStack {
                D14Glow(color: ink.glow, strength: 0.5)
                VStack(spacing: 2) {
                    HStack {
                        Text(selectedRow?.displayName ?? snapshot?.walletName ?? "Wallet")
                            .font(.system(size: 13, weight: .bold, design: .rounded))
                            .lineLimit(1)
                        Spacer(minLength: 4)
                        D14ModeChip(mode: .coins)
                    }
                    .padding(.horizontal, 7)

                    Spacer(minLength: 0)
                    D14Coin(
                        row: selectedRow,
                        imageData: nil,
                        diameter: proxy.size.width < 190 ? 82 : 98,
                        muted: false
                    )
                    Text(amount)
                        .font(.system(size: proxy.size.width < 190 ? 21 : 25,
                                      weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .lineLimit(1)
                        .minimumScaleFactor(0.62)
                    Spacer(minLength: 0)

                    D14Filmstrip(rows: rows, currentIndex: $currentIndex)
                }
                .padding(.top, 1)
                .padding(.bottom, 3)
            }
        }
    }
}

struct D14Filmstrip: View {
    let rows: [SnapshotRow]
    @Binding var currentIndex: Int

    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 8) {
                ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
                    let isCurrent = index == currentIndex
                    Button {
                        withAnimation(.easeInOut(duration: 0.18)) {
                            currentIndex = index
                        }
                    } label: {
                        D14Coin(
                            row: row,
                            imageData: nil,
                            diameter: isCurrent ? 32 : 22,
                            muted: !isCurrent
                        )
                        .padding(3)
                        .overlay {
                            if isCurrent {
                                Circle().stroke(.white.opacity(0.9), lineWidth: 2)
                            }
                        }
                    }
                    .buttonStyle(.plain)
                }
            }
            .frame(minHeight: 38)
            .padding(.horizontal, 2)
        }
        .contentMargins(.horizontal, -6, for: .scrollContent)
        .scrollIndicators(.hidden)
    }
}

struct D14Coin: View {
    let row: SnapshotRow?
    let imageData: Data?
    let diameter: CGFloat
    let muted: Bool

    private var ink: D14Ink { D14Ink(hex: row?.tickerColor ?? "#F7931A") }
    private var image: UIImage? { imageData.flatMap(UIImage.init(data:)) }

    var body: some View {
        ZStack {
            Circle().fill(
                AngularGradient(colors: [ink.deep, ink.glow, ink.fill, ink.deep, ink.glow], center: .center)
            )
            Circle().fill(Color.black.opacity(0.34)).padding(4)
            Circle().fill(
                RadialGradient(colors: [ink.fill, ink.deep], center: .topLeading, startRadius: 2, endRadius: diameter)
            )
            .padding(7)
            if let image {
                Image(uiImage: image).resizable().scaledToFill()
                    .frame(width: min(48, diameter * 0.58), height: min(48, diameter * 0.58))
                    .clipShape(Circle())
            } else {
                Text(row.map { String($0.tick.prefix(1)) } ?? "X")
                    .font(.system(size: min(38, diameter * 0.38), weight: .black, design: .rounded))
                    .foregroundStyle(ink.onFill)
            }
            Circle().stroke(ink.glow.opacity(0.8), lineWidth: 2)
        }
        .frame(width: diameter, height: diameter)
        .saturation(muted ? 0.05 : 1)
        .shadow(color: ink.glow.opacity(0.55), radius: 13)
    }
}

struct D14Glow: View {
    let color: Color
    let strength: Double

    var body: some View {
        RadialGradient(
            colors: [color.opacity(strength), color.opacity(strength * 0.28), .clear],
            center: UnitPoint(x: 0.5, y: 0.42),
            startRadius: 0,
            endRadius: 145
        )
        .ignoresSafeArea()
    }
}

struct D14Ink {
    let fill: Color
    let deep: Color
    let glow: Color
    let onFill: Color

    init(hex: String) {
        let value = UInt64(hex.dropFirst(), radix: 16) ?? 0xF7931A
        let red = CGFloat((value >> 16) & 0xFF) / 255
        let green = CGFloat((value >> 8) & 0xFF) / 255
        let blue = CGFloat(value & 0xFF) / 255
        var hue: CGFloat = 0
        var saturation: CGFloat = 0
        var brightness: CGFloat = 0
        UIColor(red: red, green: green, blue: blue, alpha: 1)
            .getHue(&hue, saturation: &saturation, brightness: &brightness, alpha: nil)
        let clampedSaturation = saturation < 0.08 ? 0.35 : max(saturation, 0.35)
        let clampedBrightness = min(max(brightness, 0.45), 0.8)
        let fillUi = UIColor(hue: hue, saturation: clampedSaturation,
                             brightness: clampedBrightness, alpha: 1)
        let deepUi = UIColor(hue: hue, saturation: clampedSaturation,
                             brightness: clampedBrightness * 0.45, alpha: 1)
        let glowUi = UIColor(hue: hue, saturation: max(clampedSaturation, 0.6),
                             brightness: 1, alpha: 1)
        fill = Color(fillUi)
        deep = Color(deepUi)
        glow = Color(glowUi)
        onFill = clampedBrightness > 0.62 ? .black : .white
    }
}
#endif
