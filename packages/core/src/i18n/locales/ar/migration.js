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
    'migration.defaultWalletName': 'XChainمحفظة الاسترداد',
    'migration.backupRestore': 'هذه الكلمات الـ 12 هي عبارة الاسترداد الجديدة الخاصة بك. اكتبها على الورق وقم بتخزينها بأمان. يمكنك استخدام العبارة لاستعادة محفظتك الجديدة على جهاز آخر.',
    'migration.encryptingWallet': 'XChain تقوم المنصة بتشفير المحفظة الجديدة بكلمة المرور الخاصة بك. قد يستغرق هذا دقيقة واحدة على بعض الأجهزة. أبقِ التطبيق مفتوحًا. محفظتك القديمة تبقى دون تغيير.',
    'migration.setupWallet': 'قم بإعداد محفظة جديدة',
    'migration.walletNameHelp': 'قم بتسمية المحفظة الجديدة في قوائم المحفظة على هذا الجهاز.',
    'migration.title': 'ترقية المحفظة',
    'migration.backupPageLabel': 'عمل نسخة احتياطية من عبارة الاسترداد الجديدة',
    'migration.backupConfirmLabel': 'لقد قمت بتدوين عبارة الاسترداد الجديدة وقمت بتخزينها بأمان.',
    'migration.backupConfirmHelp': 'يؤكد أن العبارة الجديدة محفوظة في مكان آمن. بعد ذلك، تقوم بإعادة كتابة بعض الكلمات لإثبات ذلك، قبل إنشاء المحفظة الجديدة.',
    'migration.verifyPageLabel': 'التحقق من عبارة الاسترداد الجديدة',
    'migration.verifyNote': 'أدخل الكلمات المطلوبة من عبارة الاسترداد التي كتبتها للتو. يتم إنشاء المحفظة الجديدة فقط بعد تطابق كل كلمة.',
    'migration.wordLabel': 'كلمة {position}',
    'migration.wordHelp': 'اكتب الكلمة {position} من عبارة الاسترداد الجديدة التي كتبتها للتو.',
    'migration.doneNote': 'تم التحقق من عبارة الاسترداد الجديدة الخاصة بك وحفظ المحفظة. محفظتك القديمة لم تتغير، ولن يتحرك أي شيء حتى تقوم بمراجعتها وإرسالها. يمكن لكل عملية مسح نقل أرصدة الرموز المميزة وملكيات الرموز المميزة، والتحقق من تخزين مفاتيح إلغاء قفل المحتوى المسور بأمان أولاً.',
    'migration.sendCoinsSeparately': 'أرسل أرصدة العملات المحلية بشكل منفصل.',
    'migration.loadFailed': 'فشل تحميل بعض عناوين الترحيل.',
    'migration.loading': 'جارٍ تحميل عناوين الترحيل…',
    'migration.noneToSweep': 'لا توجد عناوين قديمة متاحة للبحث عنها.',
    'migration.noLegacyAddress': 'لا يوجد عنوان قديم على هذه الشبكة.',
    'migration.legacyAddress': 'العنوان القديم',
    'migration.newAddress': 'عنوان جديد',
    'migration.swept': 'اجتاحت',
    'migration.reviewSweep': 'مراجعة الاجتياح',
    'migration.dismissList': 'رفض القائمة',
    'migration.finish': 'إنهاء',
    'migration.whyUpgrade': 'يؤدي هذا إلى إنشاء محفظة جديدة تحتوي على عبارة استرداد قياسية وعناوين جديدة. تكتب العبارة الجديدة، ثم تنقل عملاتك المميزة من المحفظة القديمة إلى المحفظة الجديدة. العملات المعدنية (BTC، LTC، DOGE) لا تتحرك إلا عندما ترسلها بنفسك، لذا احتفظ ببعضها مقابل رسوم الشبكة. تبقى المحفظة القديمة على هذا الجهاز دون تغيير.',
    'migration.generatePhrase': 'إنشاء عبارة الاسترداد',
    'migration.walletNameLabel': 'اسم المحفظة الجديد',
    'migration.passwordHelp': 'يقوم بتشفير المحفظة الجديدة على هذا الجهاز. استخدم على الأقل {min} حرفًا.',
    'migration.confirmPasswordHelp': 'اكتب نفس كلمة المرور مرة أخرى لتأكيد كلمة مرور المحفظة الجديدة.',
};

export default messages;
