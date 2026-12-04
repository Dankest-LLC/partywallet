// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

const messages = {
    'screen.PreflightPanel.partialBatchApproval': 'قبلت الشبكة هذه المعاملة، لكنها لم تؤكد كل الأوامر فيها (أكدت {accepted} من أصل {total}). أما الباقي فلا يحمل أي موافقة من الشبكة.',
    'screen.PreflightPanel.networkVerdictUnavailable': 'تعذر الحصول على قرار من الشبكة، لذلك أُجريت الفحوص المحلية فقط. لا يُعد هذا موافقة من الشبكة.',
    'screen.PreflightPanel.commandUnjudged': 'لم تحكم الشبكة على هذا الأمر، لذلك لا تغطيه إلا الفحوص المحلية. لا يُعد هذا موافقة من الشبكة عليه.',
    'screen.PreflightPanel.oracleFeesUnverified': 'على هذه الدفعة رسوم استخدام أوراكل مستحقة لا يستطيع الفحص المسبق تأكيد تغطيتها. أكد المبالغ أدناه قبل التوقيع.',
    'screen.issueTokenForm.initialMintExceedsSupply': 'لا يمكن أن تتجاوز كمية السكّ الأولي الحد الأقصى للمعروض.',
    'screen.issueTokenForm.maxMintAddressBelowTransaction': 'لا يمكن أن يكون الحد الأقصى للسكّ لكل عنوان أقل من الحد الأقصى للسكّ لكل معاملة.',
    'screen.issueTokenForm.invalidOwnershipAddress': 'عنوان نقل الملكية غير صالح للشبكة النشطة.',
    'screen.issueTokenForm.invalidInitialMintDestination': 'وجهة السكّ الأولي غير صالحة للشبكة النشطة.',
    'screen.issueTokenForm.parentOwnershipUnconfirmed': 'تعذر تأكيد أن {parent} رمز مميز تملكه هذه المحفظة. تحقق من رمز التداول والاتصال، ثم حاول مرة أخرى.',
    'screen.issueTokenForm.parentNotOwned': 'لا تملك هذه المحفظة {parent}. لا يمكن إنشاء رمز فرعي إلا بواسطة مالك الرمز المميز الأصل.',
};

export default messages;
