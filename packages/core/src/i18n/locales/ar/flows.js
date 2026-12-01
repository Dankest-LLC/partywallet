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
    'flows.broadcastQueue.unavailable': 'تعذر التحقق من عمليات الإرسال المعلقة. لم يتم التوقيع على أي شيء. حاول مرة أخرى.',
    'flows.nameSale.alreadyListed': '{tick} مدرج بالفعل للبيع من هذه المحفظة.',
    'flows.dispenserAddress.self': 'هذا هو عنوان المصدر نفسه، لذا يمكنه دائمًا استضافة الموزع الخاص به.',
    'flows.dispenserAddress.preference': 'مسموح به: يتيح هذا العنوان لأي شخص فتح موزع عليه.',
    'flows.dispenserAddress.fresh': 'مسموح به: هذا العنوان ليس له تاريخ على السلسلة، لذلك يمكن لأي شخص فتح أول موزع عليه.',
    'flows.dispenserAddress.origin': 'مسموح به: لقد فتح عنوان المصدر الخاص بك موزعًا هنا من قبل، لذلك قد يفتح موزعًا آخر.',
    'flows.dispenserAddress.ownerOnly': 'يتيح هذا العنوان لمالكه فتح الموزعات فقط.',
    'flows.dispenserAddress.unknown': 'تعذر التأكد من أن هذا العنوان يقبل الموزع الخاص بك؛ سوف تقرر الشبكة. إذا رفض، يتم فقدان رسوم الشبكة.',
    'flows.pairPartner.unavailableHelp': 'ينطبق الاقتران فقط على المحفظة التي تم إعدادها بهاتف آخر. اختر ما يفعله هذا الهاتف أولاً، ثم قم بإقرانه بالهاتف الآخر.',
    'flows.pairPartner.pairSigner': 'قم بإقران هاتف المُوقع',
    'flows.pairPartner.pairWatcher': 'قم بإقران الهاتف الآخر',
    'flows.pairPartner.watcherHelp': 'تعرض هذه المحفظة عملاتك المعدنية وتبني معاملات غير موقعة. قم بإقرانه بالهاتف الآخر الذي يحمل نفس عبارة الاسترداد ويوقعها في وضع عدم الاتصال.',
    'flows.pairPartner.signerHelp': 'تقوم هذه المحفظة بتوقيع المعاملات دون الاتصال بالإنترنت. قم بإقرانه بالهاتف الآخر الذي يحمل نفس عبارة الاسترداد ويظهر عملاتك المعدنية.',
    'flows.pairPartner.modeMismatch': 'تم إعداد كلا الهاتفين لنفس الوظيفة. يقوم أحدهما بالتوقيع والآخر ببناء المعاملات، لذا قم بإعداد أحدهما مرة أخرى مع الوظيفة الأخرى.',
    'flows.pairPartner.noSharedChains': 'لا توجد شبكة مشتركة بين المحفظتين، لذلك لا يوجد شيء للمقارنة. قم بتشغيل شبكة مطابقة واحدة على الأقل في كلتا المحفظتين وحاول مرة أخرى.',
    'flows.pairPartner.seedMismatch': 'تم إنشاء هاتين المحفظتين من عبارات استرداد مختلفة ({chains} غير متطابقة). استعادة كلا النصفين من نفس العبارة والاقتران مرة أخرى.',
    'flows.pairPartner.paired': 'يقترن. تأتي كلتا المحفظتين من نفس عبارة الاسترداد وتوافقان على {count, plural, one{#شبكة} other{#الشبكات}}.',
    'flows.protocolFee.freeLabel': 'هذا الإجراء ليس له رسوم بروتوكول',
    'flows.protocolFee.freeHint': 'يتم تطبيق رسوم الشبكة فقط، لذلك ليس هناك ما يجب دفعه فوقها.',
    'flows.protocolFee.forfeit': 'يتم إرسال الرسوم عبر السلسلة ولا يتم استردادها إذا رفضت الشبكة هذه المعاملة.',
    'flows.protocolFee.conditionalForfeit': 'إذا كان هذا الإجراء يفرض رسومًا واحدة، فسيتم إرساله عبر السلسلة ولا يتم استرداده إذا رفضت الشبكة هذه المعاملة.',
    'flows.protocolFee.amount': 'رسوم بروتوكول هذا الإجراء هي {amount} XCHAIN.',
    'flows.protocolFee.paidIn': 'يتم دفع رسوم البروتوكول في {ticker}',
    'flows.protocolFee.paidInPlural': 'يتم دفع رسوم البروتوكول بالـ {ticker}',
    'flows.protocolFee.onlyWay': '{ticker} هي الطريقة الوحيدة لدفع رسوم البروتوكول على هذه الشبكة.',
    'flows.protocolFee.unverifiedNotice': 'المبلغ دقيق، لكن الشبكة لا تتحقق من إجراءات العقد مقدمًا، لذلك لا يمكنها إخبارك مسبقًا ما إذا كان سيتم قبول هذا العقد أم لا. إذا تم رفضه، فسيتم إنفاق الرسوم.',
    'flows.protocolFee.toggleLabel': 'دفع رسوم البروتوكول في {ticker}',
    'flows.protocolFee.toggleHelp': 'يختار الرصيد الذي يدفع رسوم البروتوكول لهذا الإجراء: {ticker}، المرسل في هذه المعاملة، أو رصيد XCHAIN الخاص بك.',
    'flows.feesCard.calculating': 'حساب',
    'flows.feesCard.free': 'مجاني',
    'flows.feesCard.pricedAtReview': 'بسعر عند المراجعة',
    'flows.feesCard.total': 'المجموع',
    'flows.feesCard.title': 'السرعة والرسوم',
    'flows.feesCard.networkFeeHelpLabel': 'مساعدة في رسوم الشبكة',
    'flows.feesCard.networkFeeHelp': 'تدفع لعمال المناجم الذين يؤكدون هذه الصفقة. السرعة الأسرع تدفع أكثر وتؤكد عاجلاً.',
    'flows.feesCard.protocolFeeLoading': 'تحميل رسوم البروتوكول',
    'flows.feesCard.protocolAtReview': 'رسوم البروتوكول عند المراجعة',
    'flows.rbf.unsupportedBuild': 'استبدال الرسوم غير مدعوم في هذا الإصدار.',
    'flows.rbf.noEntry': 'لا يوجد دخول ليحل محل.',
    'flows.rbf.noHash': 'لا يوجد تجزئة للمعاملة في هذا الإدخال.',
    'flows.rbf.alreadyConfirmed': 'تم تأكيده بالفعل.',
    'flows.rbf.actionUnsupported': '{action} الإجراءات لا يمكن رفع رسومها.',
    'flows.rbf.notAllowed': 'لم تسمح هذه المعاملة باستبدال الرسوم.',
    'flows.rbf.nothingToUndo': 'لا يوجد شيء للتراجع عنه.',
    'flows.rbf.cancelConfirmed': 'تم تأكيد الإلغاء بالفعل.',
    'flows.signRisk.alwaysConfirm': 'لقد قمت بتعيين المحفظة لتتطلب دائمًا تأكيدًا صريحًا للتحقق من علامات الأجهزة.',
    'flows.signRisk.multisig': 'تستحق مساهمات التوقيع المتعدد فحصًا واضحًا. يثق المشاركون في التوقيع بهذا التوقيع.',
    'flows.signRisk.firstRecipient': 'المتلقي لأول مرة. تأكد من تطابق العنوان الموجود على جهازك مع ما هو موضح هنا.',
    'flows.signRisk.largeAmount': 'كمية كبيرة ({amount} ساتس). قم بتأكيد المسار والعنوان على جهازك.',
    'flows.pasteIntegrity.changed': 'تم تغيير محتويات الحافظة بين اللصق وإعادة القراءة.',
    'flows.submit.nothingSigned': 'لم يتم التوقيع على أي شيء.',
    'flows.submit.spendConflict': 'إحدى العملات التي أنفقتها هذه المعاملة كانت مستخدمة بالفعل في معاملة أخرى. لم يتم إرسال أي شيء.',
    'flows.coinpay.paymentInFlight': 'هناك دفعة لهذه المباراة في طريقها بالفعل. لم يتم إرسال أي شيء: الدفع مرة أخرى يرسل العملة مرة ثانية. التحقق من التاريخ للدفع المبكر.',
};

export default messages;
