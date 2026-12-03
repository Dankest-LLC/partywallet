// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { addEnglish } from '../../../store.js';

const messages = {
    'screen.NativeFeeToggle.paymentChoice': "On sends the protocol fee's {ticker} equivalent as an on-chain output; off deducts the fee from your XCHAIN balance. {hint}",

    'screen.NetworkStatusIndicator.unreachable': 'unreachable',
    'screen.NetworkStatusIndicator.someServicesUnavailable': 'some services are unavailable',
    'screen.NetworkStatusIndicator.servicesUnavailable': '{services} unavailable',
    'screen.NetworkStatusIndicator.networkConnected': 'Network connected',
    'screen.NetworkStatusIndicator.networkDegraded': 'Network degraded',
    'screen.NetworkStatusIndicator.networkOffline': 'Network offline',
    'screen.NetworkStatusIndicator.checkingNetwork': 'Checking network',
    'screen.NetworkStatusIndicator.affectedNetworks': '{label}: {networks}',
    'screen.NetworkStatusIndicator.noSelectedNetworkReachable': '{label}: no selected network is reachable',
    'screen.NetworkStatusIndicator.triggerLabel': '{networkName}. {explanation}',

    'screen.OpenOrdersPanel.loadOpenOrders': 'load your open orders',
    'screen.OpenOrdersPanel.changeAutoPay': 'change auto pay for this order',
    'screen.OpenOrdersPanel.loadOrders': 'load your orders',
    'screen.OpenOrdersPanel.yourOrders': 'your orders',
    'screen.OpenOrdersPanel.getAddressesMalformed': 'getAddressesByChain: malformed response',
    'screen.OpenOrdersPanel.getMarketOrdersMalformed': 'getMarketOrders: malformed response',

    'screen.PlaceOrderPanel.defaultWindow': 'Default window',
    'screen.PlaceOrderPanel.priceAndSizeTotal': 'Price and size total',
    'screen.PlaceOrderPanel.placeOrderFailed': "Couldn't place this order. Something went wrong. Try again.",
    'screen.PlaceOrderPanel.placeThisOrder': 'place this order',
    'screen.PlaceOrderPanel.priceAndSizeRequired': 'Price and size are required.',
    'screen.PlaceOrderPanel.priceAndSizePositive': 'Price and size must be positive numbers.',
    'screen.PlaceOrderPanel.pricePrecision': 'Price can have at most 18 decimal places.',
    'screen.PlaceOrderPanel.enterPriceFirst': 'Enter a price first.',
    'screen.PlaceOrderPanel.shareTooSmall': 'At this price an amount goes in steps of {step} {tick}, more than this share covers.',
    'screen.PlaceOrderPanel.orderCounterparty': 'the order counterparty',
    'screen.PlaceOrderPanel.fillsBestAsk': 'Fills now at the best ask',
    'screen.PlaceOrderPanel.fillsBestBid': 'Fills now at the best bid',
    'screen.PlaceOrderPanel.waitsAsBid': 'Waits on the book as a bid',
    'screen.PlaceOrderPanel.waitsAsAsk': 'Waits on the book as an ask',
    'screen.PlaceOrderPanel.atPrice': 'at {price} {tick}',

    'screen.PortfolioChart.twentyFourHours': '24h',
    'screen.PortfolioChart.oneWeek': '1W',
    'screen.PortfolioChart.oneMonth': '1M',
    'screen.PortfolioChart.threeMonths': '3M',
    'screen.PortfolioChart.sixMonths': '6M',
    'screen.PortfolioChart.oneYear': '1Y',
    'screen.PortfolioChart.yearToDate': 'YTD',
    'screen.PortfolioChart.priceHistoryUnavailable': 'Price history is unavailable.',
    'screen.PortfolioChart.loadPriceHistory': 'load portfolio price history',

    'screen.PreflightPanel.networkExpectsSuccess': 'The network checked this action and expects it to succeed.',
    'screen.PreflightPanel.expirationNotChecked': "The network checks this trade's expiration when the transaction confirms. It wasn't checked here.",
    'screen.PreflightPanel.noBalanceCheck': "What this trade gives isn't drawn from a token balance, so no balance check applies to it.",
    'screen.PreflightPanel.noticeFallback': 'The pre-flight checks added a note about this action.',
    'screen.PreflightPanel.willLikelyFail': 'Will likely fail',
    'screen.PreflightPanel.reviewWarnings': 'Review warnings',
    'screen.PreflightPanel.localChecksOnly': 'Local checks only',
    'screen.PreflightPanel.partlyChecked': 'Partly checked',
    'screen.PreflightPanel.looksGood': 'Looks good',

    'screen.QueuedBroadcastBanner.transactionsReady': '{count, plural, one {1 transaction is ready to send.} other {{count} transactions are ready to send.}}',
    'screen.QueuedBroadcastBanner.review': 'Review',
    'screen.QueuedBroadcastBanner.transactionSent': 'Transaction sent.',
    'screen.QueuedBroadcastBanner.transactionRemoved': 'Transaction removed from the queue.',
    'screen.QueuedBroadcastBanner.removeFailed': "Couldn't remove this transaction. It's still waiting to send.",
    'screen.QueuedBroadcastBanner.removeUnconfirmed': "Couldn't confirm whether this transaction was removed. Check the queue again.",
    'screen.QueuedBroadcastBanner.permanentFailureRemoved': 'The network refused this transaction for good, so it was removed from the queue. Check your activity first: it may already have gone through.',
    'screen.QueuedBroadcastBanner.removedWithoutSending': "This transaction is no longer in the queue and wasn't sent this time. Check your activity to see what happened to it.",
    'screen.QueuedBroadcastBanner.sendingElsewhere': 'This transaction is being sent from another window. Wait for that send to finish.',
    'screen.QueuedBroadcastBanner.retryAfter': 'Sending failed, and the transaction is still queued. Try again in {seconds} {seconds, plural, one {second} other {seconds}}.',
    'screen.QueuedBroadcastBanner.retryWhenReachable': 'Sending failed, and the transaction is still queued. You can try sending it again once the network is reachable.',
    'screen.QueuedBroadcastBanner.justNow': 'just now',
    'screen.QueuedBroadcastBanner.secondsAgo': '{value}s ago',
    'screen.QueuedBroadcastBanner.minutesAgo': '{value}m ago',
    'screen.QueuedBroadcastBanner.hoursAgo': '{value}h ago',

    'screen.RawPsbtViewer.copyFailed': 'Copy Failed: Clipboard Unavailable',
    'screen.RawPsbtViewer.actionFields': 'Action Fields',

    'screen.ReachabilityLine.lastChecked': 'Last checked {time} ago.',
    'screen.ReachabilityLine.seconds': '{value}s',
    'screen.ReachabilityLine.minutes': '{value}m',
    'screen.ReachabilityLine.hours': '{value}h',
    'screen.ReachabilityLine.unknown': 'Unknown',
};

addEnglish(messages);

export default messages;
