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
    'actionDetail.back': 'العودة إلى التاريخ',
    'actionDetail.title': 'العمل',
    'actionDetail.empty.title': 'لم يتم تحديد أي إجراء',
    'actionDetail.empty.body': 'تظهر تفاصيل الإجراء هنا بعد تحديد الإجراء.',
    'actionDetail.offline': 'أنت غير متصل. إظهار تفاصيل الإجراء المحفوظ. ستكون إجراءات الشبكة متاحة عند عودة الاتصال.',
    'actionDetail.actions.label': 'إجراءات هذه الصفقة',
    'actionDetail.actions.speedUp': 'تسريع',
    'actionDetail.actions.speedingUp': 'تسريع…',
    'actionDetail.actions.speedUpDescription': 'أرسله مرة أخرى برسوم أعلى حتى يتم التأكيد عاجلاً',
    'actionDetail.actions.dismissFailed': 'إزالة من التاريخ',
    'actionDetail.actions.dismissFailedDescription': 'قم بمسح هذا الإرسال الفاشل من السجل الخاص بك',
    'actionDetail.actions.viewDispenser': 'عرض الموزع',
    'actionDetail.actions.viewDispenserDescription': 'افتح الموزع الذي أنشأه هذا الإجراء',
    'actionDetail.actions.openNewWindow': 'فتح في نافذة جديدة',
    'actionDetail.actions.openNewWindowDescription': 'أبقِ هذا الإجراء مفتوحًا في نافذته الخاصة',
    'actionDetail.actions.viewOnExplorer': 'عرض على المستكشف',
    'actionDetail.actions.viewOn': 'عرض على {explorer}',
    'actionDetail.actions.explorerDescription': 'شاهد هذه المعاملة على مستكشف الكتل',
    'actionDetail.actions.shareReceipt': 'إيصال المشاركة',
    'actionDetail.actions.shareReceiptDescription': 'شارك الحقائق العامة لهذه الصفقة',
    'actionDetail.actions.copyReceipt': 'نسخ الإيصال',
    'actionDetail.actions.copyReceiptDescription': 'انسخ الحقائق العامة لهذه الصفقة',
    'actionDetail.actions.saveContact': 'حفظ كجهة اتصال',
    'actionDetail.actions.saveContactDescription': 'احفظ عنوان الطرف الآخر في جهات الاتصال الخاصة بك',
    'actionDetail.actions.cancelTransaction': 'إلغاء المعاملة',
    'actionDetail.actions.cancelling': 'جارٍ الإلغاء…',
    'actionDetail.actions.cancelDescription': 'أرسل العملات مرة أخرى إلى هذه المحفظة قبل أن يتم تأكيدها',
    'actionDetail.receipt.shareTitle': 'XChainإيصال المعاملة',
    'actionDetail.receipt.copied': 'تم نسخ إيصال المعاملة.',
    'actionDetail.receipt.shareUnavailable': 'المشاركة غير متاحة.',
    'actionDetail.hero.to': 'أرسلت إلى',
    'actionDetail.hero.from': 'تم الاستلام من',
    'actionDetail.hero.source': 'مصنوعة من',
    'actionDetail.status.label': 'حالة المعاملة',
    'actionDetail.status.confirmed': 'تم تأكيد المعاملة',
    'actionDetail.step.signed': 'وقعت',
    'actionDetail.step.broadcast': 'بث',
    'actionDetail.step.processed': 'تمت معالجتها',
    'actionDetail.step.dropped': 'انخفض',
    'actionDetail.step.notSeen': 'لم يتم رؤيته',
    'actionDetail.stepState.done': 'كامل',
    'actionDetail.stepState.current': 'قيد التقدم',
    'actionDetail.stepState.todo': 'لم يبدأ',
    'actionDetail.stepState.problem': 'توقف',
    'actionDetail.view.label': 'عرض العمل',
    'actionDetail.field.verification': 'التحقق',
    'actionDetail.field.firstSeen': 'شوهد لأول مرة',
    'actionDetail.field.broadcastAt': 'وقت البث',
    'actionDetail.field.replacement': 'معاملة الاستبدال',
    'actionDetail.field.failureDetails': 'تفاصيل الفشل',
    'actionDetail.field.output': 'الإخراج {number}',
    'actionDetail.output.amountTo': '{amount} {tick} إلى',
    'actionDetail.help.networkFee': 'ما تفرضه الشبكة لتضمين هذه المعاملة في كتلة، يتم دفعه بعملة الشبكة.',
    'actionDetail.help.total': 'المبلغ بالإضافة إلى رسوم الشبكة: كل ما أخذته هذه المعاملة من المحفظة.',
    'actionDetail.contact.help': 'الاسم الذي يتم حفظ هذا العنوان به في جهات الاتصال الخاصة بك.',
    'actionDetail.contact.nameRequired': 'الاسم مطلوب.',
};

export default messages;
