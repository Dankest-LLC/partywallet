// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const messages = {
    'market.reversePair': 'عكس الزوج إلى {pair}',
    'market.reverseTitle': 'عكس إلى {pair}',
    'market.stats.high24h': 'ارتفاع 24 ساعة',
    'market.stats.low24h': '24 ساعة منخفضة',
    'market.stats.volume24h': '24 ساعة المجلد',
    'market.notFound.title': 'لم يتم العثور على السوق',
    'market.notFound.body': 'ربما تم إغلاقه أو لم تتم فهرسته بعد.',
    'market.summary': 'ملخص السوق',
    'market.refreshPrices': 'تحديث الأسعار',
    'market.stalePrice': 'آخر تداول مضى عليه أكثر من 24 ساعة. التحقق من السعر قبل تقديم الطلب.',
    'market.loading': 'تحميل السوق',
    'market.panels': 'لوحات السوق',
    'market.change24hLabel': 'التغيير على مدار 24 ساعة. {change}',
    'market.loadFailed': 'تعذر التحميل {list}.',
    'market.removeFromWatchlist': 'إزالة من قائمة المراقبة',
    'market.addToWatchlist': 'أضف إلى قائمة المراقبة',
    'market.rangeChangeLabel': '{range} التغيير: {change}',
    'market.change24hShort': '24 ساعة {change}',
    'market.priceChartLabel': '{pair} الرسم البياني للسعر',
    'market.priceLabel': '{pair} السعر',
    'market.myOrders': 'أوامري',
    'market.filter.label': 'سوق التصفية',
    'market.filter.searchBook': 'ابحث في الكتاب حسب السعر أو الحجم',
    'market.filter.searchTrades': 'بحث الصفقات حسب السعر أو المبلغ أو المعاملة',
    'market.filter.searchOrders': 'ابحث في طلباتك حسب السعر أو المبلغ أو المعاملة',
    'market.filter.orderStatus': 'حالة الطلب',
    'market.filter.allOrders': 'جميع الطلبات',
    'market.filter.noMatches': 'لا توجد صفوف تطابق البحث.',
    'market.filter.noOrders': 'لا توجد أوامر في هذا السوق حتى الآن.',
    'market.openOnExplorer': 'افتح هذا السوق على المستكشف',
    'market.listRegion': 'الأسواق',
    'market.resizeList': 'تغيير حجم قائمة السوق',
    'market.resizeListHint': 'اسحب لتغيير حجم قائمة السوق، أو اضغط على مفتاح الإدخال لإعادة التعيين.',
    'market.trade.title': 'التجارة {pair}',
    'market.trade.loadFailed': 'تعذر تحميل {list}.',
    'market.trade.orThe': ' أو ',
    'market.trade.buying': 'شراء',
    'market.trade.selling': 'بيع',
    'market.trade.payAsset': 'دفع الأصول',
    'market.trade.getAsset': 'احصل على الأصول',
    'market.trade.placeOrder': 'وضع النظام',
    'market.trade.pillBuy': 'BUY',
    'market.trade.pillSell': 'SELL',
    'market.trade.summarySwapBuy': 'شراء {amount} لـ {value}',
    'market.trade.summarySwapSell': 'البيع {amount} لـ{value}',
    'market.trade.summaryLimitBuy': 'شراء {amount} بسعر {price} لكل منهما، مقابل {value}',
    'market.trade.summaryLimitSell': 'بيع {amount} بسعر {price} لكل وحدة، مقابل {value}',
    'market.trade.summaryMarketBuy': 'شراء {amount} الآن بأفضل سعر، بحوالي {value}',
    'market.trade.summaryMarketSell': 'بيع {amount} الآن بأفضل عرض، بحوالي {value}',
    'market.trade.bestAskFillsNow': 'من الأفضل أن تسأل، يملأ الآن',
    'market.trade.bestBidFillsNow': 'أفضل عرض، يملأ الآن',
    'market.trade.youPay': 'أنت تدفع',
    'market.trade.flipToSell': 'اقلب للبيع',
    'market.trade.flipToBuy': 'الوجه للشراء',
    'market.trade.balance': 'الرصيد {amount}',
    'market.trade.priceEach': 'عند {price} لكل منهما',
};

export default messages;
