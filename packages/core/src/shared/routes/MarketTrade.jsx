// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

// The Trade page (route `market-trade`), opened by the Market page's Buy and Sell buttons
// or a tapped book price. Limit and Market both compose protocol limit orders; the fork
// hides the unrelated Swap ticket while retaining the shared order form and signing path.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ListPage, PageHeader, Screen, StatusMessage } from '@xchain-wallet/core/ui';
import { flows as flowsLib } from '@xchain-wallet/core';
import { t } from '../../i18n/index.js';
import '../../i18n/locales/en/market.js';
// PartyWallet fork seam: Load copy used by the protocol-only market panel.
import '../../i18n/locales/en/components.js';
import { useMessaging, screenVariantFor } from '../useMessaging.js';
import { PlaceOrderPanel } from '../components/PlaceOrderPanel.jsx';
import { tidyQuotePrice } from '../components/marketTradeParts.jsx';
import { RouteErrorBoundary } from '../components/RouteErrorBoundary.jsx';
import { normalizeOrderbook } from '../../market/orderbook.js';
import { sampleMatchesFor, sampleOrderbookFor } from '../../market/sampleMarketData.js';
import { normalizeMarketHistoryRowExact } from '../../market/history_rows.js';
import { readFailureMessage } from '../utils/readFailureMessage.js';
import { startVisibleInterval } from '../utils/visibleInterval.js';
import styles from './MarketTrade.module.css';

// 30 s: BTC blocks are 10 min apart, so the quote changes at most once per block.
const QUOTE_POLL_MS = 30_000;

/**
 * @param {object} props
 * @param {string} props.walletId
 * @param {string} props.chainId
 * @param {string} props.tick1
 * @param {string} props.tick2
 * @param {'buy' | 'sell'} [props.side]
 * @param {'swap' | 'market'} [props.mode]   Swap is normalized to the order form
 * @param {string | null} [props.price]      a picked order-book price (opens Limit)
 * @param {number} [props.pick]              counts book picks, so the same price picked again refills
 * @param {() => void} props.onBack
 */
// PartyWallet fork seam: Render protocol markets as limit orders only.
export function MarketTrade({ walletId, chainId, tick1, tick2, side: initialSide = 'buy', price: pickedPrice = null, pick, onBack }) {
    const { messaging, shell } = useMessaging();
    const variant = screenVariantFor(shell);
    const demo = flowsLib.isDemoWallet(walletId);
    const [side, setSide] = useState(/** @type {'buy' | 'sell'} */ (initialSide === 'sell' ? 'sell' : 'buy'));
    const [quoteKey, setQuoteKey] = useState(0);
    const panelRoot = useRef(null);

    // Disable and hide the inherited Swap segment without changing the shared panel.
    useEffect(() => {
        const groups = panelRoot.current?.querySelectorAll('[role="radiogroup"]') || [];
        const orderType = [...groups].find((group) => (
            group.getAttribute('aria-label') === t('components.placeOrderPanel.orderType')
        ));
        const swap = orderType?.querySelector('[role="radio"]');
        if (!swap) return;
        swap.hidden = true;
        swap.disabled = true;
        swap.setAttribute('aria-hidden', 'true');
    });

    // The best bid and ask, polled like the order book itself so Market
    // orders and Fill now take a current quote.
    const [book, setBook] = useState(/** @type {{ bid: string | null, ask: string | null }} */ ({ bid: null, ask: null }));
    const [bookError, setBookError] = useState(/** @type {string | null} */ (null));
    useEffect(() => {
        let cancelled = false;
        let requestId = 0;
        const read = async () => {
            const current = ++requestId;
            try {
                const resp = await messaging.getOrderbook({ chainId, tick1, tick2 });
                if (cancelled || current !== requestId) return;
                let normalized = normalizeOrderbook(resp);
                if (demo && normalized.bids.length === 0 && normalized.asks.length === 0) {
                    normalized = normalizeOrderbook(sampleOrderbookFor(tick1, tick2));
                }
                setBook({ bid: normalized.bids[0]?.displayPrice ?? null, ask: normalized.asks[0]?.displayPrice ?? null });
                setBookError(null);
            } catch (err) {
                if (cancelled || current !== requestId) return;
                if (demo) {
                    const sample = normalizeOrderbook(sampleOrderbookFor(tick1, tick2));
                    setBook({ bid: sample.bids[0]?.displayPrice ?? null, ask: sample.asks[0]?.displayPrice ?? null });
                }
                setBookError(readFailureMessage(err, 'load the order book'));
            }
        };
        if (typeof document === 'undefined' || document.visibilityState !== 'hidden') read();
        const stop = startVisibleInterval(read, QUOTE_POLL_MS);
        return () => {
            cancelled = true;
            stop();
        };
    }, [messaging, chainId, tick1, tick2, demo, quoteKey]);

    // The last trade, from the same history feed the Market page reads: the
    // Limit price starts there and the Price field's hint names it.
    const [historyRows, setHistoryRows] = useState(/** @type {any[]} */ ([]));
    const [historyError, setHistoryError] = useState(/** @type {string | null} */ (null));
    useEffect(() => {
        let cancelled = false;
        setHistoryError(null);
        messaging.getMarketHistory({ chainId, tick1, tick2 })
            .then((resp) => {
                if (cancelled) return;
                const rows = historyRowsOf(resp);
                setHistoryRows(rows.length > 0 ? rows : (demo ? sampleMatchesFor(tick1, tick2) : []));
            })
            .catch((err) => {
                if (cancelled) return;
                setHistoryRows(demo ? sampleMatchesFor(tick1, tick2) : []);
                setHistoryError(readFailureMessage(err, 'refresh market prices'));
            });
        return () => { cancelled = true; };
    }, [messaging, chainId, tick1, tick2, demo, quoteKey]);
    const lastPrice = useMemo(() => lastTradePrice(historyRows, tick1, tick2), [historyRows, tick1, tick2]);

    const failed = [bookError ? 'order book' : null, historyError ? 'prices' : null].filter(Boolean);

    return (
        <Screen
            variant={variant}
            header={<PageHeader onBack={onBack} title={t('market.trade.title', { pair: `${tick1}/${tick2}` })} />}
        >
            <ListPage className={styles.page}>
                {failed.length > 0 ? (
                    <StatusMessage
                        variant="error"
                        recovery={{ label: t('common.tryAgain'), onAction: () => setQuoteKey((key) => key + 1) }}
                    >
                        {t('market.trade.loadFailed', { list: failed.join(t('market.trade.orThe')) })}
                    </StatusMessage>
                ) : null}

                <div ref={panelRoot}>
                    <RouteErrorBoundary variant="compact" resetKey={`${chainId}:${tick1}:${tick2}:trade`}>
                        <PlaceOrderPanel
                            key={`${chainId}:${tick1}:${tick2}`}
                            walletId={walletId}
                            chainId={chainId}
                            tick1={tick1}
                            tick2={tick2}
                            layout="trade"
                            view="market"
                            onViewChange={() => {}}
                            side={side}
                            onSideChange={setSide}
                            bestBid={book.bid}
                            bestAsk={book.ask}
                            lastPrice={lastPrice}
                            prefillPrice={pickedPrice}
                            prefillPick={pick}
                            initialOrderType="limit"
                        />
                    </RouteErrorBoundary>
                </div>
            </ListPage>
        </Screen>
    );
}

function historyRowsOf(resp) {
    if (!resp) return [];
    if (Array.isArray(resp)) return resp;
    for (const key of ['data', 'rows', 'history']) if (Array.isArray(resp[key])) return resp[key];
    return [];
}

/** The newest trade price, tidied as the starting limit price reads it. */
function lastTradePrice(rows, tick1, tick2) {
    let price = null;
    let lastTs = -Infinity;
    for (const row of rows || []) {
        const parsed = normalizeMarketHistoryRowExact(row, tick1, tick2);
        if (!parsed) continue;
        if (parsed.timestamp > lastTs) { lastTs = parsed.timestamp; price = parsed.price; }
    }
    return tidyQuotePrice(price);
}
