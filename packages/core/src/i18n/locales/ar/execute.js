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
    'execute.review.title': 'مراجعة مكالمة العقد',
    'execute.loadingAddresses': 'جارٍ تحميل العناوين…',
    'execute.success': 'طريقة بث الدعوة.',
    'execute.contract': 'العقد',
    'execute.contractName': 'اسم العقد',
    'execute.title': 'تنفيذ العقد',
    'execute.contractHelp': 'العقد الذي يستدعي هذا الأسلوب. استخدم أيقونة القائمة لاختيار عقد آخر.',
    'execute.pickContract': 'اختر عقدًا آخر',
    'execute.deposit': 'إيداع',
    'execute.tokenLabel': 'رمز مميز',
    'execute.method': 'الطريقة',
    'execute.params': 'الحجج',
    'execute.protocolFee': 'رسوم البروتوكول',
    'execute.tokenToDeposit': 'رمز للإيداع',
    'execute.callContract': 'عقد الاتصال',
    'execute.caller': 'من',
    'execute.callerHelp': 'العنوان الذي يتصل بالعقد ويدفع رسوم الشبكة والاتصال والتوقيع.',
    'execute.methodHelp': 'طريقة العقد للاستدعاء، من الطرق المصرح بها في العقد.',
    'execute.paramHelp': 'الوسيطة {name}، من النوع {type}، تم تمريرها إلى الطريقة.',
    'execute.methodsLoading': 'تحميل طرق العقد...',
    'execute.methodsLoadFailed': 'تعذر تحميل طرق هذا العقد. تحقق من اتصالك وحاول مرة أخرى.',
    'execute.noMethods': 'لا يعلن هذا العقد عن أي طرق للاتصال.',
    'execute.chooseMethod': 'اختر طريقة.',
    'execute.linkUnknownMethod': 'يسمي هذا الرابط الطريقة {method}، لكن هذا العقد لا يعلن عنها. اختر طريقة من القائمة.',
    'execute.linkTooManyArgs': 'يمرر هذا الارتباط وسائط أكثر مما يستغرقه {method} ({count}). اختر طريقة من القائمة.',
    'execute.noDeposit': 'لا إيداع',
    'execute.depositTokenHelp': 'رمز اختياري يتم إرساله إلى العقد في نفس المعاملة، قبل تشغيل الطريقة. اتركه فارغًا لاستدعاء الطريقة بدون إيداع.',
    'execute.depositAmount': 'مبلغ الإيداع',
    'execute.depositHint': 'تم إرساله إلى العقد رقم {contract} في نفس المعاملة قبل المكالمة. يمكن إيداع الرموز المميزة الموجودة على {chain} فقط.',
    'execute.balanceAvailable': '{amount} {tick} متاح',
    'execute.removeDeposit': 'إزالة الإيداع',
    'execute.networkHelp': 'الشبكة التي يعمل عليها العقد، والتي يتم تحديدها بواسطة العقد الذي تتصل به.',
};

export default messages;
