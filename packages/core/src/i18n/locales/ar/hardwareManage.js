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
    'hardwareManage.actionsList': 'إجراءات محفظة الأجهزة',
    'hardwareManage.setActive': 'تعيين كمحفظة نشطة',
    'hardwareManage.reconnect': 'أعد الاتصال',
    'hardwareManage.reconnectLine': 'قم بتوصيله وفتحه لاستخدامه مرة أخرى',
    'hardwareManage.rename': 'إعادة تسمية',
    'hardwareManage.renameLine': 'قم بتغيير الاسم الموضح في هذا التطبيق',
    'hardwareManage.accountsLine': 'الاطلاع على حساباتها وإضافتها وتعديلها',
    'hardwareManage.unlink': 'إلغاء الارتباط',
    'hardwareManage.unlinkLine': 'قم بإزالته من هذا التطبيق، وتبقى العملات المعدنية آمنة',
    'hardwareManage.detail.added': 'تمت إضافته إلى هذا التطبيق',
    'hardwareManage.status.unlock': 'يحتاج إلى فتح',
    'hardwareManage.balancesTitle': 'الوصول إلى الجهاز',
    'hardwareManage.balancesNote': 'تظهر الأرصدة بدون الجهاز . يحتاج الإرسال إلى توصيله.',
    'hardwareManage.addNetworkTitle': 'أضف شبكة',
    'hardwareManage.addNetworkList': 'شبكات للإضافة',
    'hardwareManage.addNetworkRow': 'أضف {network}',
    'hardwareManage.addNetworkLine': 'اقرأ عنوانه من {vendor} الخاص بك',
    'hardwareManage.addNetworkReading': 'القراءة من {vendor} الخاص بك.',
    'hardwareManage.addNetworkFailed': 'لا يمكن قراءتها من {vendor} الخاص بك. تأكد من توصيله وإلغاء قفله، ثم حاول مرة أخرى.',
    'hardwareManage.waitingTitle': 'شبكات الانتظار',
    'hardwareManage.waitingList': 'الشبكات تنتظر تطبيقها',
    'hardwareManage.waitingNoticeTitle': 'تمت إضافة الحساب',
    'hardwareManage.waitingLine': '{nameState, select, named{{name}} other{الحساب}} يضاف. افتح كل تطبيق أدناه على جهازك Ledger لإضافة شبكته، أو قم بإضافته لاحقًا من علامة تبويب العناوين الخاصة بالحساب.',
    'hardwareManage.unlinkTitle': 'إلغاء ربط المحفظة',
    'hardwareManage.unlinkNoticeTitle': 'العملات المعدنية تبقى آمنة',
    'hardwareManage.unlinkNoticeOne': 'يزيل هذا {name} وحسابه 1 من هذا التطبيق. تبقى عملاتك على {vendor}، ويمكنك توصيله مجددًا في أي وقت لرؤيتها.',
    'hardwareManage.unlinkNoticeMany': 'يؤدي هذا إلى إزالة {name} وحساباته {count} من هذا التطبيق. تبقى عملاتك المعدنية على {vendor}؛ قم بتوصيله مرة أخرى في أي وقت لرؤيتهم.',
    'hardwareManage.unlinkFailed': 'تعذر إلغاء ربط هذه المحفظة. حاول ثانية.',
    'hardwareManage.unlinkUnavailable': 'إلغاء الربط غير متاح في هذا التطبيق.',
};

export default messages;
