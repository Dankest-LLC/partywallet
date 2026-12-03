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
    'onboarding.carousel.getStarted': 'ابدأ',
    'onboarding.demo.walletExists': 'يحتوي هذا الجهاز على محفظة بالفعل. فتحه للمتابعة.',
    'onboarding.demo.unlock': 'فتح',
    'onboarding.carousel.skip': 'تخطي',
    'onboarding.carousel.steps': 'خطوات الإعداد',
    'onboarding.carousel.stepLabel': 'الخطوة {current} من {count}: {title}',
    'onboarding.carousel.next': 'التالي',
    'onboarding.backToWallets': 'العودة إلى المحافظ',
    'onboarding.leaveTheDemo': 'اترك العرض التوضيحي',
    'onboarding.licenseAgreement': 'اتفاقية الترخيص',
    'onboarding.acceptAndContinue': 'قبول ومتابعة',
    'onboarding.licenseTerms': 'شروط الترخيص',
    'onboarding.iHaveReadAndAgree': 'لقد قرأت ووافقت على هذه الشروط.',
    'onboarding.scrollToTheEndTo': 'قم بالتمرير إلى النهاية لمراجعة جميع المصطلحات.',
    'onboarding.licenseAckHelp': 'شروط استخدام تطبيق المحفظة هذا. يتم تشغيل المربع بمجرد وصولك إلى نهاية الشروط، ويتيح لك تحديده متابعة إعداد المحفظة.',
    'onboarding.leaveTheDemoFirst': 'اترك العرض التوضيحي أولاً',
    'onboarding.clearDemoCreateNewWallet': 'مسح العرض التوضيحي وإنشاء محفظة جديدة',
    'onboarding.clearDemoImportWallet': 'مسح المحفظة التجريبية والاستيرادية',
    'onboarding.keepExploringTheDemo': 'استمر في استكشاف العرض التوضيحي',
    'onboarding.theDemoUsesATemporary': 'يستخدم العرض التوضيحي كلمة مرور مؤقتة لهذا الجهاز.',
    'onboarding.clearTheDemoBeforeYou': 'امسح العرض التوضيحي قبل إنشاء المحفظة أو استيرادها. يمكن لمحفظتك بعد ذلك استخدام كلمة المرور التي تختارها.',
    'onboarding.demoBalancesAndActivityAre': 'تعد الأرصدة والنشاط التجريبي بمثابة أمثلة، لذا فإن تصفية الحساب التجريبي لا يؤثر على الأموال الحقيقية.',
    'onboarding.walletSetup': 'إعداد المحفظة',
    'onboarding.welcomeTagline': 'محفظة متعددة السلاسل لمنصة XChain.',
    'onboarding.createNewWallet': 'إنشاء محفظة جديدة',
    'onboarding.connectHardwareWallet': 'ربط محفظة الأجهزة',
    'onboarding.settingUpDemo': 'إعداد العرض التوضيحي...',
    'onboarding.tryInDemoMode': 'جرب العرض التوضيحي',
    'onboarding.OnboardingYourWallet': 'محفظتك',
    'onboarding.OnboardingYourWalletBody': 'تمنحك منصة XChain محفظة ذاتية الحفظ. تبقى أصولك على سلاسل الكتل الخاصة بها، وتُجيز مفاتيحك كل معاملة. لا تستطيع منصة XChain الوصول إلى أموالك أو تجميدها.',
    'onboarding.OnboardingRecoveryPhraseBody': 'يمنحك إنشاء محفظة عبارة الاسترداد. احتفظ بها في مكان غير متصل بالإنترنت ولا تشاركها أبداً. يمكنك استخدامها لاستعادة محفظتك على جهاز جديد.',
    'onboarding.OnboardingReviewFirst': 'راجع أولاً',
    'onboarding.OnboardingReviewFirstBody': 'لا يمكن التراجع عن معاملة مؤكدة على سلسلة الكتل. تحقق من الشبكة والعنوان والمبلغ قبل الموافقة على الإرسال.',
    'onboarding.OnboardingSupportedNetworks': 'الشبكات المدعومة',
    'onboarding.OnboardingSupportedNetworksBody': 'استخدم منصة XChain على شبكات Bitcoin وLitecoin وDogecoin المدعومة حالياً. لكل شبكة عناوينها الخاصة هنا، وتظل منفصلة كي تعرف دائماً الشبكة التي تُجري عليها عملياتك.',
    'onboarding.OnboardingReviewTermsError': 'راجع جميع شروط الترخيص للمتابعة.',
    'onboarding.OnboardingAcceptTermsError': 'حدّد "لقد قرأت ووافقت على هذه الشروط" للمتابعة.',
    'onboarding.OnboardingDemoUnavailableError': 'الوضع التجريبي غير متاح في هذا الإصدار من التطبيق.',
    'onboarding.OnboardingStartDemoError': 'تعذّر بدء الوضع التجريبي.',
    'onboarding.OnboardingConfirmDemoClearedError': 'تعذّر التأكد من مسح المحفظة التجريبية. أعد التحميل وحاول مرة أخرى.',
    'onboarding.OnboardingClearDemoError': 'تعذّر مسح المحفظة التجريبية.',
};

export default messages;
