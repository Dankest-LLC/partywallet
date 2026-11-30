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
    'unbindForm.title': 'فك ربط وحدة التحكم',
    'unbindForm.label': 'فك وحدة التحكم',
    'unbindForm.action': 'فك الارتباط',
    'unbindForm.loadingAddresses': 'جارٍ تحميل العناوين…',
    'unbindForm.loadingTokens': 'جارٍ تحميل الرموز…',
    'unbindForm.noAddresses': 'لا توجد عناوين على أي شبكة حتى الآن. استخدم "تلقي" لإنشاء واحد أولاً.',
    'unbindForm.loadFailed': 'فشل تحميل العناوين.',
    'unbindForm.noSource': 'لا يوجد عنوان على هذه الشبكة للتسجيل منه. استخدم "تلقي" لإنشاء واحد أولاً.',
    'unbindForm.noSourceSelected': 'لا يوجد عنوان مصدر متاح.',
    'unbindForm.sourceInvalid': 'عنوان المصدر المحدد غير صالح لهذه الشبكة.',
    'unbindForm.ownerPending': 'انتظر حتى تتحقق المحفظة من المالك الحالي لـ {tick}.',
    'unbindForm.classesRefreshing': 'لا تزال فئات الإجراءات قيد التحديث لهذه الشبكة. حاول مرة أخرى بعد قليل.',
    'unbindForm.failed': 'فشل إلغاء الربط.',
    'unbindForm.networkHelp': 'السلسلة التي يعمل بها الرمز المميز أو العنوان ووحدة التحكم الخاصة به. عنوان "من" الخاص بك والرسوم موجودان على هذه الشبكة.',
    'unbindForm.from': 'من',
    'unbindForm.fromHelp': 'عنوان المالك الذي يوقع هذا إلغاء الارتباط. يتطلب إلغاء ربط الرمز المميز مالك الرمز المميز؛ إلغاء ربط عنوان يستخدم هذا العنوان.',
    'unbindForm.choosePicker': 'اختر عنوان المصدر',
    'unbindForm.pickerLocked': 'يوقع عنوان مالك الرمز المميز هذا إلغاء الارتباط',
    'unbindForm.fromPickerTitle': 'من العنوان',
    'unbindForm.section': 'المراقب المالي',
    'unbindForm.target': 'ما لفك',
    'unbindForm.targetHelp': 'اختر الرمز المميز لإزالة وحدة التحكم من الرمز المميز الذي تمتلكه هذه المحفظة. اختر العنوان لإزالة وحدة التحكم من العنوان من.',
    'unbindForm.targetAddress': 'العنوان',
    'unbindForm.token': 'رمز مميز',
    'unbindForm.tokenHelp': 'الرمز المميز الذي تمتلكه هذه المحفظة والذي تمت إزالة وحدة التحكم فيه.',
    'unbindForm.selectToken': 'حدد رمزًا مميزًا',
    'unbindForm.tokenRequired': 'اختر الرمز المميز الذي يتم إيقاف تشغيل وحدة التحكم الخاصة به.',
    'unbindForm.thisAddress': 'هذا العنوان',
    'unbindForm.actionClass': 'فئة العمل',
    'unbindForm.actionClassHelp': 'الفئة التي تأتي وحدة التحكم الخاصة بها. إلغاء ربط واحد يزيل فئة واحدة.',
    'unbindForm.allNote': 'يزيل ربط الالتقاط. تبقى الارتباطات الخاصة بفئة معينة في مكانها.',
    'unbindForm.ownershipNote': 'الملكية: تحويلات الرمز المميز نفسه (بما في ذلك عملية المسح)، وليس تحويلات أرصدته.',
    'unbindForm.watcherNote': 'يقوم هاتف آخر بالتوقيع على هذه المحفظة، مما يؤدي إلى إنشاء معاملة غير موقعة ولا يمكن التوقيع عليها.',
    'unbindForm.memo': 'مذكرة',
    'unbindForm.none': 'لا شيء',
    'unbindForm.summaryToken': 'إلغاء ربط وحدة التحكم على {tick} ({actionClass})',
    'unbindForm.summaryAddress': 'إلغاء ربط وحدة تحكم العنوان ({actionClass})',
    'unbindForm.doneTitle': 'إلغاء ربط البث.',
    'unbindForm.doneMessage': 'ستقوم الشبكة بإزالة وحدة التحكم قريبًا.',
    'unbindForm.transactionId': 'الصفقة ID',
    'unbindForm.noTokensTitle': 'لا توجد الرموز المملوكة',
    'unbindForm.noTokensBody': 'تظهر هنا الرموز المميزة التي تمتلكها هذه المحفظة على هذه الشبكة.',
    'unbindForm.networkFee': 'رسوم الشبكة: {amount} {coin}',
};

export default messages;
