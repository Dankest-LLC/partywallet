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
    'parallelComposer.title': 'قائمة انتظار العمل',
    'parallelComposer.summary': '{actions, plural, one{# العمل} other{# الإجراءات}} عبر {networks, plural, one{#شبكة} other{#الشبكات}}',
    'parallelComposer.noRollback': 'لا يتم تسوية الإجراءات على الشبكات المختلفة كوحدة واحدة؛ فقط المبادلة الفردية تكتمل معًا.',
    'parallelComposer.confirmNotice': 'يتم توقيع كل إجراء في قائمة الانتظار ويبث من تلقاء نفسه: إذا فشل إجراء لاحق، فستظل الإجراءات المرسلة بالفعل مرسلة.',
    'parallelComposer.statusPrefix': 'الحالة',
    'parallelComposer.rowStatusPrefix': 'حالة الصف {row}',
    'parallelComposer.rowEmpty': 'لا يوجد إجراء حتى الآن',
    'parallelComposer.fileLabel': 'محتويات الملف',
    'parallelComposer.fileHelp': 'اختر الملف الذي ينشر هذا الإجراء FILE وحدات البايت الخاصة به.',
    'parallelComposer.fileHint': 'مطلوب ملف غير فارغ قبل المراجعة أو التوقيع.',
    'parallelComposer.fileLoading': 'جاري التحميل {name}…',
    'parallelComposer.fileSelected': 'المحدد: {name}',
    'parallelComposer.fileFallbackName': 'ملف',
    'parallelComposer.fileRequired': 'اختر ملفًا غير فارغ للنشر.',
    'parallelComposer.fileEmpty': 'الملف المحدد فارغ. اختر ملفًا غير فارغ.',
    'parallelComposer.fileUnreadable': 'لم تتمكن المحفظة من قراءة الملف المحدد. اختره مرة أخرى أو استخدم ملفًا آخر.',
    'parallelComposer.fileReading': 'انتظر حتى ينتهي تحميل الملف المحدد.',
};

export default messages;
