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
    'confirmStandard.feeNotKnown': 'غير معروف بعد',
    'confirmStandard.facts': 'تفاصيل العمل',
    'confirmStandard.fact.actionCode': 'رمز العمل',
    'confirmStandard.fact.locks': 'أقفال',
    'confirmStandard.fact.youSend': 'أنت ترسل',
    'confirmStandard.fact.assetRecipients.one': '{amount} إلى {count} مستلم',
    'confirmStandard.fact.assetRecipients.other': '{amount} إلى {count} المستلمين',
    'confirmStandard.lockChip': '{what} مقفل',
    'confirmStandard.checking': 'جارٍ التحقق من الشبكة…',
    'confirmStandard.change': 'التغيير',
    'confirmStandard.changeNone': 'لا شيء، تحت {amount} {ticker} يذهب إلى الرسوم',
    'confirmStandard.notRefunded': '{value}، لا يتم ردها في حالة الرفض',
    'confirmStandard.sentence.sendTo': 'أرسل {amount} {tick} إلى',
    'confirmStandard.sentence.sendMany': 'أرسل {totals} إلى {count} مستلمين',
    'confirmStandard.sentence.assetCount': '{count} الأصول',
    'confirmStandard.sentence.issue': 'قم بإصدار رمز مميز جديد، {tick}',
    'confirmStandard.sentence.buy': 'شراء {get} لـ {give}',
    'confirmStandard.sentence.publishFile': 'نشر كملف عام',
    'confirmStandard.sentence.publishGatedFile': 'نشر كملف مسور',
    'confirmStandard.sentence.transferList': 'نقل القائمة إلى المالك الجديد',
    'confirmStandard.sentence.transferThisList': 'انقل هذه القائمة إلى المالك الجديد',
    'confirmStandard.sentence.shareList': 'مشاركة القائمة على كل سلسلة',
    'confirmStandard.newOwner': 'مالك جديد',
    'confirmStandard.fact.list': 'قائمة',
    'confirmStandard.fact.members': 'الأعضاء',
    'confirmStandard.sentence.signTransaction': 'التوقيع على هذه الصفقة',
    'confirmStandard.sentence.unknownAction': 'عمل غير معروف',
    'confirmStandard.sentence.review': 'قم بمراجعة هذا الإجراء',
    'confirmStandard.status.checked': 'تم الفحص: سوف يمر هذا.',
    'confirmStandard.status.unknownAction': 'عمل غير معروف',
    'confirmStandard.status.unknownActionBody': 'لا يمكن لهذه المحفظة أن تشرح ما يفعله هذا الإجراء. لا توافق عليه إلا إذا كنت تثق في مصدره.',
    'confirmStandard.warning.fail': 'هذا سوف يفشل',
    'confirmStandard.warning.failUnexplained': 'لم يقدم فحص الشبكة أي سبب.',
    'confirmStandard.warning.signAnyway': 'ضع علامة اختيار على أي حال للموافقة عليه.',
    'confirmStandard.warning.warn': 'تحقق من ذلك قبل الموافقة',
    'confirmStandard.warning.partial': 'تم فحصه جزئيًا فقط',
    'confirmStandard.warning.partialBody': 'لم تتحقق الشبكة إلا من جزء من هذا الإجراء، لذا قد يفشل الباقي.',
    'confirmStandard.warning.partialBatch': 'أكدت الشبكة {accepted} من {total} الأوامر في هذه المعاملة. أما الباقي فلا يحمل أي موافقة على الشبكة.',
    'confirmStandard.warning.restricted': 'يمكن تشغيل بعض عمليات التحقق فقط لهذا الإجراء.',
    'confirmStandard.settleChecks.title': 'تم التحقق منه عندما يستقر',
    'confirmStandard.settleChecks.body': 'وافقت الشبكة على هذا الإجراء. يتم التحقق من بعض حدود هذا الرمز المميز عند تسويته.',
    'confirmStandard.warning.notCheckedLine': 'لم يتم التحقق منه مع الشبكة، لذلك قد يستمر الفشل.',
    'confirmStandard.warning.unreached': 'لم يتم التوصل إلى قرار الشبكة، لذلك تم إجراء عمليات التحقق المحلية فقط.',
    'confirmStandard.warning.oracleFeesOwed': 'تدين هذه الدفعة برسوم استخدام أوراكل التي لا يمكن التأكد من تغطية الشيك لها. تحقق من كل مبلغ مستحق قبل الموافقة عليه.',
    'confirmStandard.blocked.password': 'أدخل كلمة المرور الخاصة بك للموافقة.',
    'confirmStandard.blocked.passwordField': 'أدخل كلمة المرور الخاصة بك.',
    'confirmStandard.blocked.device': 'قم بتوصيل وفتح جهازك للموافقة.',
    'confirmStandard.blocked.deviceConfirm': 'ضع علامة على أنك راجعت التفاصيل الموجودة على جهازك للموافقة.',
    'confirmStandard.blocked.checking': 'انتظر حتى انتهاء فحص الشبكة، ثم قم بالموافقة.',
    'confirmStandard.blocked.fails': 'سيفشل هذا، لذا لن تقوم الموافقة بإرساله.',
    'confirmStandard.blocked.signAnyway': 'ضع علامة اختيار على أي حال في الأعلى للموافقة عليها.',
    'confirmStandard.blocked.offline': 'أنت غير متصل بالإنترنت. أعد الاتصال للموافقة.',
    'confirmStandard.blocked.testSend': 'اختر كيفية التعامل مع الاختبار المرسل أعلاه، ثم قم بالموافقة.',
    'confirmStandard.blocked.wallet': 'اختر محفظة للموافقة عليها.',
    'confirmStandard.blocked.signInAddress': 'اختر العنوان الذي تريد تسجيل الدخول به.',
    'confirmStandard.blocked.confirmStep': 'أكمل الخطوة أعلاه "الموافقة"، ثم "الموافقة".',
};

export default messages;
