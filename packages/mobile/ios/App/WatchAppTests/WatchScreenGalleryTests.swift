// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import ImageIO
import SwiftUI
import UniformTypeIdentifiers
import WidgetKit
import XCTest
@testable import WatchApp

@MainActor
final class WatchScreenGalleryTests: XCTestCase {
    fileprivate struct GalleryItem {
        let number: Int
        let name: String
        let image: CGImage
    }

    private let decoder = JSONDecoder()
    private let now: Int64 = 1_700_000_000_000

    func testWritesGallery() throws {
        let fixtures = try XCTUnwrap(WatchFixtureFiles.directory())
        let output = try galleryDirectory()
        let size = WatchRender.screenSize()
        let device = size.width < 190 ? "41mm" : "49mm"
        let snapshot = try decode(Snapshot.self, named: "snapshot-rows50", in: fixtures)
        let capped = try decode(Snapshot.self, named: "snapshot-capped", in: fixtures)
        let empty = try decode(Snapshot.self, named: "snapshot-empty", in: fixtures)
        let hidden = try decode(Snapshot.self, named: "snapshot-hidden", in: fixtures)
        let alerts = try decode([SnapshotInboxItem].self, named: "inbox-alerts", in: fixtures)
        let receive = try decode([SnapshotReceive].self, named: "receive-chains", in: fixtures)
        let request = try decode(Request.self, named: "request-confirm", in: fixtures)
        let detail = try decode(Detail.self, named: "detail-cached", in: fixtures)
        let row = try XCTUnwrap(snapshot.rows.first)
        let alert = try XCTUnwrap(alerts.first)
        let token = TokenDetailPresenter.present(row: row, detail: detail, phoneReachable: true)
        let requestDate = Date(timeIntervalSince1970: 0)
        let requestContent = try XCTUnwrap(
            RequestLongLook(request: request, openOnPhone: {}).presentation(at: requestDate)
        )
        var items: [GalleryItem] = []

        func add<ViewType: View>(_ name: String, _ view: ViewType) throws {
            let number = items.count + 1
            let image = try rendered(view, size: size, name: name)
            let item = GalleryItem(number: number, name: name, image: image)
            try write(image, to: output.appendingPathComponent(
                String(format: "%02d-%@-%@.png", number, name, device)
            ))
            items.append(item)
        }

        try add("balances-fiat", BalancesScreen(
            snapshot: snapshot, mode: .fiat, phoneReachable: true, now: now,
            setMode: { _ in }, open: { _ in }
        ))
        try add("balances-units", BalancesScreen(
            snapshot: snapshot, mode: .units, phoneReachable: true, now: now,
            setMode: { _ in }, open: { _ in }
        ))
        try add("balances-capped", BalancesScreen(
            snapshot: capped, mode: .fiat, phoneReachable: true, now: now,
            setMode: { _ in }, open: { _ in }
        ))
        try add("balances-empty", BalancesScreen(
            snapshot: empty, mode: .fiat, phoneReachable: true, now: now,
            setMode: { _ in }, open: { _ in }
        ))
        try add("menu", GalleryTitledContent(titleKey: "w1.menu", content: WatchMenuScreen(
            mode: .fiat, isTestNetwork: false, unreadCount: 2, waitingCount: 0,
            setMode: { _ in }, open: { _ in }
        )))
        try add("menu-request", GalleryTitledContent(titleKey: "w1.menu", content: WatchMenuScreen(
            mode: .fiat, isTestNetwork: false, unreadCount: 2, waitingCount: 1,
            setMode: { _ in }, open: { _ in }
        )))
        try add("receive", ReceiveScreen(receive: receive))
        try add("receive-empty", ReceiveScreen(receive: []))
        try add("alerts", GalleryTitledContent(titleKey: "w3.title", content: AlertsScreen(
            inbox: alerts, now: now, markRead: { _ in }
        )))
        try add("alerts-empty", GalleryTitledContent(titleKey: "w3.title", content: AlertsScreen(
            inbox: [], now: now, markRead: { _ in }
        )))
        try add("alert-detail", GalleryTitledContent(titleKey: "w4.title", content: AlertDetailScreen(
            item: alert, now: now, onOpenOnPhone: {}
        )))
        try add("requests", GalleryTitledContent(titleKey: "w4.title", content: AlertDetailScreen(
            request: request, now: now, onDismissRequest: {}, onOpenOnPhone: {}
        )))
        try add("status", GalleryTitledContent(titleKey: StatusRows.titleKey, content: StatusScreen(
            reachable: true, balancesAt: snapshot.balancesAt, session: snapshot.session,
            hideAmounts: false, appVersion: "1.0.0", onToggleHideAmounts: { _ in }
        )))
        try add("token-detail", GalleryTitledContent(titleKey: "w2.title", content: TokenDetailScreen(
            display: token, onOpenOnPhone: {}
        )))
        try add("not-set-up", NotSetUpScreen(
            textKey: "state.openWalletOnPhone"
        ))
        try add("locked", GalleryState(content: Locked()))
        try add("unreachable", GalleryState(content: Unreachable()))
        try add("hidden-amounts", BalancesScreen(
            snapshot: hidden, mode: .fiat, phoneReachable: true, now: now,
            setMode: { _ in }, open: { _ in }
        ))
        try add("loading", GalleryState(content: Loading()))
        try add("alert-long-look", GalleryState(content: AlertLongLook(
            item: alert, now: now, alwaysOn: false
        )))
        try add("alert-long-look-always-on", GalleryState(content: AlertLongLook(
            item: alert, now: now, alwaysOn: true
        )))
        try add("request-long-look", GalleryState(content: ScrollView {
            RequestLongLookContent(
                content: requestContent,
                expiresAt: request.expiresAt,
                date: requestDate,
                openOnPhone: {}
            )
        }))

        let complication = ComplicationView(entry: WidgetEntry(
            date: Date(timeIntervalSince1970: Double(now) / 1_000),
            badge: .request,
            headline: .total(snapshot.totals.fiatText),
            age: WidgetFrames.Age(key: "state.ageMinutes", n: 12),
            relevance: nil
        ))
        try add("complication-circular", GalleryComplication(
            content: AnyView(complication.content(for: .accessoryCircular)),
            contentSize: CGSize(width: 80, height: 80)
        ))
        try add("complication-corner", GalleryComplication(
            content: AnyView(complication.content(for: .accessoryCorner)),
            contentSize: CGSize(width: 80, height: 80)
        ))
        try add("complication-inline", GalleryComplication(
            content: AnyView(complication.content(for: .accessoryInline)),
            contentSize: CGSize(width: size.width - 16, height: 30)
        ))
        try add("complication-rectangular", GalleryComplication(
            content: AnyView(complication.content(for: .accessoryRectangular)),
            contentSize: CGSize(width: size.width - 16, height: 80)
        ))

        XCTAssertGreaterThanOrEqual(items.count, 20)
        let sheet = try renderedSheet(items: items, screenSize: size)
        try write(sheet, to: output.appendingPathComponent("gallery-\(device).png"))
    }

    private func rendered<ViewType: View>(
        _ view: ViewType,
        size: CGSize,
        name: String
    ) throws -> CGImage {
        let image = try XCTUnwrap(
            WatchRender.image(view.environment(\.colorScheme, .dark), size: size),
            "\(name) produced no image"
        )
        XCTAssertEqual(image.width, Int(size.width * 2), name)
        XCTAssertEqual(image.height, Int(size.height * 2), name)
        XCTAssertFalse(WatchRender.isBlank(image), "\(name) rendered blank")
        return image
    }

    private func renderedSheet(items: [GalleryItem], screenSize: CGSize) throws -> CGImage {
        let layout = GallerySheet.Layout(screenSize: screenSize, itemCount: items.count)
        let renderer = ImageRenderer(content: GallerySheet(items: items, layout: layout))
        renderer.scale = 2
        renderer.proposedSize = ProposedViewSize(layout.size)
        let image = try XCTUnwrap(renderer.cgImage, "Gallery sheet produced no image")
        XCTAssertEqual(image.width, Int(layout.size.width * 2))
        XCTAssertEqual(image.height, Int(layout.size.height * 2))
        return image
    }

    private func galleryDirectory() throws -> URL {
        let environment = ProcessInfo.processInfo.environment
        if let configured = environment["WATCH_GALLERY_DIR"]
            ?? environment["TEST_RUNNER_WATCH_GALLERY_DIR"], !configured.isEmpty {
            let url = URL(fileURLWithPath: configured, isDirectory: true)
            try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
            return url
        }

        var repository = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
        while repository.path != repository.deletingLastPathComponent().path {
            if FileManager.default.fileExists(
                atPath: repository.appendingPathComponent("package.json").path
            ) {
                let output = repository.appendingPathComponent("tmp/watch-gallery", isDirectory: true)
                try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
                return output
            }
            repository.deleteLastPathComponent()
        }
        throw CocoaError(.fileNoSuchFile)
    }

    private func decode<Value: Decodable>(
        _ type: Value.Type,
        named name: String,
        in directory: URL
    ) throws -> Value {
        try decoder.decode(type, from: WatchFixtureFiles.data(name, in: directory))
    }

    private func write(_ image: CGImage, to url: URL) throws {
        let destination = try XCTUnwrap(CGImageDestinationCreateWithURL(
            url as CFURL,
            UTType.png.identifier as CFString,
            1,
            nil
        ))
        CGImageDestinationAddImage(destination, image, nil)
        XCTAssertTrue(CGImageDestinationFinalize(destination), url.lastPathComponent)
    }
}

private struct GalleryTitledContent<Content: View>: View {
    let titleKey: String
    let content: Content

    var body: some View {
        VStack(spacing: 0) {
            Text(LocalizedStringKey(titleKey))
                .font(.headline)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 10)
            content
        }
    }
}

private struct GalleryState<Content: View>: View {
    let content: Content

    var body: some View {
        ZStack {
            Color.black
            content.padding()
        }
    }
}

private struct GalleryComplication: View {
    let content: AnyView
    let contentSize: CGSize

    var body: some View {
        ZStack {
            Color.black
            content.frame(width: contentSize.width, height: contentSize.height)
        }
    }
}

private struct GallerySheet: View {
    struct Layout {
        let screenSize: CGSize
        let itemCount: Int
        let columns = 4
        let spacing: CGFloat = 18
        let padding: CGFloat = 24
        let labelHeight: CGFloat = 54

        var rows: Int { Int(ceil(Double(itemCount) / Double(columns))) }
        var cellSize: CGSize {
            CGSize(width: screenSize.width + 24, height: screenSize.height + labelHeight)
        }
        var size: CGSize {
            CGSize(
                width: padding * 2 + CGFloat(columns) * cellSize.width
                    + CGFloat(columns - 1) * spacing,
                height: padding * 2 + CGFloat(rows) * cellSize.height
                    + CGFloat(max(rows - 1, 0)) * spacing
            )
        }
    }

    let items: [WatchScreenGalleryTests.GalleryItem]
    let layout: Layout

    var body: some View {
        VStack(spacing: layout.spacing) {
            ForEach(0 ..< layout.rows, id: \.self) { row in
                HStack(alignment: .top, spacing: layout.spacing) {
                    ForEach(0 ..< layout.columns, id: \.self) { column in
                        let index = row * layout.columns + column
                        if index < items.count {
                            cell(items[index])
                        } else {
                            Color.clear.frame(
                                width: layout.cellSize.width,
                                height: layout.cellSize.height
                            )
                        }
                    }
                }
            }
        }
        .padding(layout.padding)
        .frame(width: layout.size.width, height: layout.size.height, alignment: .topLeading)
        .background(Color(red: 0.035, green: 0.04, blue: 0.055))
        .environment(\.colorScheme, .dark)
    }

    private func cell(_ item: WatchScreenGalleryTests.GalleryItem) -> some View {
        VStack(spacing: 6) {
            Image(decorative: item.image, scale: 2, orientation: .up)
                .frame(width: layout.screenSize.width, height: layout.screenSize.height)
            Text(String(format: "%02d  %@", item.number, item.name))
                .font(.system(size: 18, weight: .bold))
                .foregroundStyle(.white)
                .multilineTextAlignment(.center)
                .lineLimit(2)
                .minimumScaleFactor(0.7)
                .frame(width: layout.cellSize.width, height: layout.labelHeight)
        }
        .frame(width: layout.cellSize.width, height: layout.cellSize.height, alignment: .top)
    }
}
