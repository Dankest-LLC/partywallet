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
    'uploadMethod.label': 'طريقة التحميل',
    'uploadMethod.help': 'كيف يصل الملف إلى السلسلة. يقوم تحميل Taproot بكتابة الملف بأكمله في إدخال Taproot واحد، مع الالتزام ومعاملة الكشف، وبتكلفة أقل. المعيار هو المسار الأصلي: الملفات الصغيرة تعتمد على مخرج بيانات واحد، ويتم تقسيم الملفات الأكبر حجمًا إلى مخرجات البرنامج النصي التي تكشفها المعاملة الثانية.',
    'uploadMethod.taproot': 'تحميل Taproot',
    'uploadMethod.taprootDescription': 'التزام واحد، ثم كشف يحمل الملف بأكمله.',
    'uploadMethod.standard': 'قياسي',
    'uploadMethod.standardDescription': 'المسار الأصلي: تقسيم الملف إلى مخرجات نصية صغيرة.',
    'uploadMethod.cheapest': 'أرخص',
    'uploadMethod.fee': 'رسوم الشبكة حوالي {amount} {ticker}',
    'uploadMethod.multipartPending': 'العمل على الأجزاء والرسوم.',
    'uploadMethod.reason.hardware': 'لا تستطيع محافظ الأجهزة التوقيع على معاملة الكشف حتى الآن.',
    'uploadMethod.reason.watcher': 'غير متاح عند قيام هاتف آخر بالتوقيع: لا يمكنه التوقيع على الكشف.',
    'uploadMethod.reason.watchOnly': 'لا يمكن لعنوان المراقبة فقط التوقيع على معاملة الكشف.',
    'uploadMethod.reason.signer': 'لا يمكن لهذا العنوان التوقيع على معاملة الكشف.',
    'uploadMethod.reason.litecoinPending': 'ليس في وضع التشغيل Litecoin حتى تقوم المحفظة بتشغيل عناوين Taproot.',
    'uploadMethod.reason.noTaproot': 'لا تدعم Dogecoin بروتوكول Taproot.',
    'uploadMethod.reason.chain': 'لا تحتوي هذه الشبكة على Taproot.',
    'uploadMethod.reason.tooLarge': 'هذا الملف كبير جدًا بالنسبة له: قياسي يحمل ما يصل إلى {cap}.',
    'uploadMethod.reason.tooLargeFor': 'كبير جدًا بالنسبة لهذه الطريقة: فهو يحمل ما يصل إلى {cap}.',
    'uploadMethod.review.fee': 'رسوم التحميل المقدرة',
    'uploadMethod.review.multipartMethod': '{method}, {summary}',
    'uploadMethod.confirmLine': 'طريقة التحميل: {method}.',
};

export default messages;
