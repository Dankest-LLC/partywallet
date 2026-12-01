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
    'receive.thisWalletIsInSigner': 'هذه المحفظة هي الموقعة لهاتف آخر. يقوم بتوقيع المعاملات المبنية على هذا الهاتف، لكن ليس لديه عنوان لتلقي الأموال. يظهر وضع المحفظة الخاص بها في تفاصيل المحفظة وتم اختياره عند إعداد المحفظة.',
    'receive.chooseAReceiveAddress': 'اختر عنوان الاستلام',
    'receive.generateNewAddress': 'إنشاء عنوان جديد',
    'receive.newAddress': 'جديد',
    'receive.copyQrCode': 'انسخ الكود QR',
    'receive.copyPaymentLink': 'انسخ رابط الدفع',
    'receive.shareQrPaymentLink': 'شارك QR رابط الدفع',
    'receive.viewAddressInBlockExplorer': 'عرض العنوان في كتلة اكسبلورر',
    'receive.qrActions': 'إجراءات طلب الدفع',
    'receive.copyQrCodeDescription': 'الصورة QR، جاهزة للصقه في رسالة',
    'receive.copyPaymentLinkDescription': 'العنوان والمبلغ كرابط واحد للصقه',
    'receive.shareQrPaymentLinkDescription': 'أرسل الرابط وQR من خلال تطبيق آخر',
    'receive.viewAddressInBlockExplorerDescription': 'هذا العنوان ومدفوعاته على المستكشف',
    'receive.generateNewAddressDescription': 'عنوان جديد على هذه الشبكة للدفعة القادمة',
    'receive.waitingForQr': 'جاهز بمجرد ظهور الرمز QR',
    'receive.generateAnAddressToStart': 'قم بإنشاء عنوان لبدء الاستلام.',
    'receive.generateAnAddress': 'إنشاء عنوان',
    'receive.addressType': 'نوع العنوان',
    'receive.noAddressOfType': 'لا يوجد عنوان {addressType} حتى الآن. قم بإنشاء واحد لتلقي الأموال باستخدام نوع العنوان هذا.',
    'receive.qrCodeFor': 'رمز QR لـ {address}',
    'receive.renderingQr': 'التقديم QR…',
    'receive.chooseReceiveAddress': 'اختر عنوان الاستلام',
    'receive.addressHelp': 'العنوان الذي يرسل إليه الدافع. حدده لنسخه، أو استخدم زر القائمة لاختيار عنوان أو شبكات أخرى لديك.',
    'receive.assetHelp': 'العملة أو الرمز المميز الذي تريد الدفع به. يتم إدخاله في الرمز QR ورابط الدفع مع العنوان.',
    'receive.amountHelp': 'اختياري. المبلغ المطلوب: يدخل في الرمز QR ورابط الدفع، فتملأه محفظة الدافع.',
    'receive.verifyThisReceiveAddressOn': 'تحقق من عنوان الاستلام هذا على محفظة أجهزتك',
    'receive.copyReceiveAddress': 'نسخ عنوان الاستلام',
    'receive.your': 'الخاص بك',
    'receive.addressVerifiedOnDevice': '✅ تم التحقق من العنوان على {hwDeviceLabel, select, device{جهاز} other{{hwDeviceLabel}}} الخاص بك. انها آمنة للمشاركة.',
    'receive.deviceShowedDifferentAddress': 'أظهر {hwDeviceLabel, select, device{جهاز} other{{hwDeviceLabel}}} عنوانًا مختلفًا. لا تستخدم هذا العنوان. افصل الجهاز وأعد إقرانه.',
    'receive.verifyAddressOnDeviceHint': 'تحقق من هذا العنوان على جهازك {hwDeviceLabel, select, device{جهاز} other{{hwDeviceLabel}}} قبل مشاركته. وهذا يحميك إذا تم اختراق جهاز الكمبيوتر الخاص بك.',
    'receive.checkYour': 'تحقق من {hwDeviceLabel, select, device{الجهاز} other{{hwDeviceLabel}}}…',
    'receive.verifyOnYour': 'التحقق على {hwDeviceLabel, select, device{الجهاز} other{{hwDeviceLabel}}} الخاص بك',
    'receive.multisigReceiveAddress': 'عنوان استلام بتوقيع متعدد',
    'receive.multisigQrCodeFor': 'رمز QR للتوقيع المتعدد للعنوان {address}',
    'receive.renderingMultisigQr': 'جارٍ إنشاء رمز QR للتوقيع المتعدد...',
    'receive.copyMultisignatureReceiveAddress': 'انسخ عنوان استلام التوقيع المتعدد',
    'receive.peopleWhoCanSignCosigners': 'الأشخاص الذين يمكنهم التوقيع (الموقّعون):',
    'receive.receivePayment': 'تلقي الدفع',
};

export default messages;
