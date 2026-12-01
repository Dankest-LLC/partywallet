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
    'scan.scannerAlt': 'قم بمسح الرمز QR',
    'scan.routing': 'الممسوحة ضوئيا، التوجيه…',
    'scan.pasteLabel': 'أو لصقه هنا',
    'scan.pastePlaceholder': 'إكس تشين:… / بيتكوين:… / العنوان / رمز المعاملة',
    'scan.classifyPaste': 'استخدم النص الملصق',
    'scan.error.pasteEmpty': 'الصق شيئًا أولاً.',
    'scan.error.unknownXchainIntent': 'هذا الرابط XChain غير مدعوم. تحقق من الرابط وحاول مرة أخرى.',
    'scan.error.paymentRequest': 'لا يتطابق طلب الدفع هذا مع شبكة مدعومة أو عنوان صالح. تحقق من الطلب وقم بمسحه ضوئيًا مرة أخرى، أو الصق العنوان بدلاً من ذلك.',
    'scan.error.wif': 'هذا مفتاح خاص. افتح محفظة الاستيراد، واختر المفتاح الخاص، وقم بمسحها ضوئيًا هناك.',
    'scan.error.mnemonic': 'هذه عبارة استرداد. افتح محفظة الاستيراد، واختر عبارة الاسترداد، وقم بمسحها ضوئيًا هناك.',
    'scan.error.xcwChunk': 'تم مسح جزء {n} من {total} من رمز متعدد الإطارات QR. افتح الشاشة التي طلبت هذا الرمز والتقط كل إطار هناك.',
    'scan.error.transactionHex': 'هذه معاملة موقعة. افتح معاملة البث وقم بمسحها ضوئيًا أو لصقها هناك.',
    'scan.error.backupPointer': 'هذا رمز احتياطي مشفر. احفظ ملف النسخة الاحتياطية الذي يشير إليه، ثم افتح استيراد المحفظة، واختر النسخ الاحتياطي، واختر هذا الملف.',
    'scan.error.pairingCode': 'هذا هو رمز إقران المحفظة. افتح الإعدادات، ثم خيارات متقدمة، واستخدم هاتفًا آخر كموقع، وقم بمسحه ضوئيًا هناك.',
    'scan.error.unknown': 'يحتوي هذا الرمز QR على نص لا تعرف المحفظة كيفية استخدامه. امسح رمز الدفع أو المعاملة المعتمد، أو الصقه أدناه بدلاً من ذلك.',
};

export default messages;
