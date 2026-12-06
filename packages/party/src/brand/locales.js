// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { brandEnglishMessages } from './english.js';

export const LOCALE_MESSAGE_OVERRIDES = Object.freeze({
    ar: Object.freeze({
        'actionDetail.receipt.shareTitle': 'إيصال معاملة PartyWallet',
        'extension.sign.loginTitle': 'تسجيل الدخول باستخدام PartyWallet',
        'hardwareConnect.connect.allow': 'السماح لـ PartyWallet',
        'migration.defaultWalletName': 'محفظة استرداد PartyWallet',
        'onboarding.welcomeTagline': 'المحفظة المفتوحة المصدر وغير الاحتجازية لـ Counterparty وDogeparty.',
        'scan.pastePlaceholder': 'partywallet:… / bitcoin:… / dogecoin:… / عنوان / رمز معاملة',
        'screen.scanRoute.pasteHelp': 'الصق رابطًا من نوع partywallet: أو counterparty: أو dogeparty: أو freewallet: أو dogewallet:، أو رابط دفع من نوع bitcoin: أو dogecoin:، أو عنوانًا، أو رمز معاملة. ستتعرف عليه المحفظة وتفتح الخطوة التالية المناسبة.',
        'settings.about.aSelfCustodialWalletFor': 'محفظة ذاتية الحفظ لـ Counterparty وDogeparty.',
        'settings.about.logoAlt': 'PartyWallet',
        'settings.help.endpoints.encoderUrl': 'خدمة الترميز التي تطلب منها هذه المحفظة تحويل إجراءات Counterparty وDogeparty إلى معاملات على هذه الشبكة. اتركها فارغة لاستخدام الإعداد الافتراضي.',
        'tokenDetail.actions.explorerTitle': 'افتح {tick} على Tokenscan',
    }),
    es: Object.freeze({
        'actionDetail.receipt.shareTitle': 'Recibo de transacción de PartyWallet',
        'extension.sign.loginTitle': 'Iniciar sesión con PartyWallet',
        'hardwareConnect.connect.allow': 'Permitir PartyWallet',
        'migration.defaultWalletName': 'Cartera de recuperación de PartyWallet',
        'onboarding.welcomeTagline': 'La cartera de código abierto y sin custodia para Counterparty y Dogeparty.',
        'scan.pastePlaceholder': 'partywallet:… / bitcoin:… / dogecoin:… / dirección / código de transacción',
        'screen.scanRoute.pasteHelp': 'Pega un enlace partywallet:, counterparty:, dogeparty:, freewallet: o dogewallet:; un enlace de pago bitcoin: o dogecoin:; una dirección; o un código de transacción. La cartera lo identificará y abrirá el siguiente paso correspondiente.',
        'settings.about.aSelfCustodialWalletFor': 'Una cartera de autocustodia para Counterparty y Dogeparty.',
        'settings.about.logoAlt': 'PartyWallet',
        'settings.help.endpoints.encoderUrl': 'El codificador al que esta cartera solicita que convierta las acciones de Counterparty y Dogeparty en transacciones en esta red. Déjalo vacío para usar el predeterminado.',
        'tokenDetail.actions.explorerTitle': 'Abrir {tick} en Tokenscan',
    }),
    ja: Object.freeze({
        'actionDetail.receipt.shareTitle': 'PartyWallet トランザクション取引明細',
        'extension.sign.loginTitle': 'PartyWallet でログイン',
        'hardwareConnect.connect.allow': 'PartyWalletを許可',
        'migration.defaultWalletName': 'PartyWalletリカバリーウォレット',
        'onboarding.welcomeTagline': 'CounterpartyとDogeparty向けのオープンソース、ノンカストディアルウォレット。',
        'scan.pastePlaceholder': 'partywallet:… / bitcoin:… / dogecoin:… / アドレス / トランザクションコード',
        'screen.scanRoute.pasteHelp': 'partywallet:、counterparty:、dogeparty:、freewallet:、dogewallet: のリンク、bitcoin: または dogecoin: の支払いリンク、アドレス、トランザクションコードのいずれかを貼り付けてください。ウォレットが内容を識別し、対応する次の手順を開きます。',
        'settings.about.aSelfCustodialWalletFor': 'CounterpartyとDogeparty向けのセルフカストディウォレットです。',
        'settings.about.logoAlt': 'PartyWallet',
        'settings.help.endpoints.encoderUrl': 'このネットワークで、ウォレットがCounterpartyとDogepartyのアクションをトランザクションに組み立てるよう依頼するエンコーダーです。空のままにすると初期設定を使用します。',
        'tokenDetail.actions.explorerTitle': 'Tokenscanで{tick}を開く',
    }),
    ko: Object.freeze({
        'actionDetail.receipt.shareTitle': 'PartyWallet 거래 영수증',
        'extension.sign.loginTitle': 'PartyWallet으로 로그인',
        'hardwareConnect.connect.allow': 'PartyWallet 허용',
        'migration.defaultWalletName': 'PartyWallet 복구 지갑',
        'onboarding.welcomeTagline': 'Counterparty와 Dogeparty를 위한 오픈 소스 비수탁형 지갑.',
        'scan.pastePlaceholder': 'partywallet:… / bitcoin:… / dogecoin:… / 주소 / 거래 코드',
        'screen.scanRoute.pasteHelp': 'partywallet:, counterparty:, dogeparty:, freewallet:, dogewallet: 링크, bitcoin: 또는 dogecoin: 결제 링크, 주소나 트랜잭션 코드를 붙여 넣으세요. 지갑에서 내용을 식별하고 알맞은 다음 단계를 엽니다.',
        'settings.about.aSelfCustodialWalletFor': 'Counterparty와 Dogeparty를 위한 자체 보관형 지갑입니다.',
        'settings.about.logoAlt': 'PartyWallet',
        'settings.help.endpoints.encoderUrl': '이 지갑이 이 네트워크에서 Counterparty와 Dogeparty 작업을 거래로 만들 때 요청하는 인코더입니다. 기본값을 사용하려면 비워 두세요.',
        'tokenDetail.actions.explorerTitle': 'Tokenscan에서 {tick} 열기',
    }),
    'pt-BR': Object.freeze({
        'actionDetail.receipt.shareTitle': 'Comprovante de transação da PartyWallet',
        'extension.sign.loginTitle': 'Entrar com a PartyWallet',
        'hardwareConnect.connect.allow': 'Permitir a PartyWallet',
        'migration.defaultWalletName': 'Carteira de recuperação PartyWallet',
        'onboarding.welcomeTagline': 'A carteira de código aberto e sem custódia para Counterparty e Dogeparty.',
        'scan.pastePlaceholder': 'partywallet:… / bitcoin:… / dogecoin:… / endereço / código de transação',
        'screen.scanRoute.pasteHelp': 'Cole um link partywallet:, counterparty:, dogeparty:, freewallet: ou dogewallet:; um link de pagamento bitcoin: ou dogecoin:; um endereço; ou um código de transação. A carteira identificará o conteúdo e abrirá a próxima etapa correspondente.',
        'settings.about.aSelfCustodialWalletFor': 'Uma carteira de autocustódia para Counterparty e Dogeparty.',
        'settings.about.logoAlt': 'PartyWallet',
        'settings.help.endpoints.encoderUrl': 'O codificador que esta carteira usa para transformar ações da Counterparty e da Dogeparty em transações nesta rede. Deixe vazio para usar o padrão.',
        'tokenDetail.actions.explorerTitle': 'Abrir {tick} no Tokenscan',
    }),
    ru: Object.freeze({
        'actionDetail.receipt.shareTitle': 'Квитанция транзакции PartyWallet',
        'extension.sign.loginTitle': 'Войти через PartyWallet',
        'hardwareConnect.connect.allow': 'Разрешить PartyWallet',
        'migration.defaultWalletName': 'Кошелёк восстановления PartyWallet',
        'onboarding.welcomeTagline': 'Некастодиальный кошелёк с открытым исходным кодом для Counterparty и Dogeparty.',
        'scan.pastePlaceholder': 'partywallet:… / bitcoin:… / dogecoin:… / адрес / код транзакции',
        'screen.scanRoute.pasteHelp': 'Вставьте ссылку partywallet:, counterparty:, dogeparty:, freewallet: или dogewallet:, платёжную ссылку bitcoin: или dogecoin:, адрес либо код транзакции. Кошелёк распознает содержимое и откроет подходящий следующий шаг.',
        'settings.about.aSelfCustodialWalletFor': 'Некастодиальный кошелёк для Counterparty и Dogeparty.',
        'settings.about.logoAlt': 'PartyWallet',
        'settings.help.endpoints.encoderUrl': 'Кодировщик, которого кошелёк просит собрать действия Counterparty и Dogeparty в транзакции в этой сети. Оставьте поле пустым, чтобы использовать значение по умолчанию.',
        'tokenDetail.actions.explorerTitle': 'Открыть {tick} в Tokenscan',
    }),
    'zh-CN': Object.freeze({
        'actionDetail.receipt.shareTitle': 'PartyWallet 交易收据',
        'extension.sign.loginTitle': '使用 PartyWallet 登录',
        'hardwareConnect.connect.allow': '允许 PartyWallet',
        'migration.defaultWalletName': 'PartyWallet 恢复钱包',
        'onboarding.welcomeTagline': '专为 Counterparty 和 Dogeparty 打造的开源非托管钱包。',
        'scan.pastePlaceholder': 'partywallet:… / bitcoin:… / dogecoin:… / 地址 / 交易代码',
        'screen.scanRoute.pasteHelp': '粘贴 partywallet:、counterparty:、dogeparty:、freewallet: 或 dogewallet: 链接，bitcoin: 或 dogecoin: 付款链接、地址或交易代码。钱包会识别内容并打开相应的下一步。',
        'settings.about.aSelfCustodialWalletFor': '适用于 Counterparty 和 Dogeparty 的自托管钱包。',
        'settings.about.logoAlt': 'PartyWallet',
        'settings.help.endpoints.encoderUrl': '此钱包请求编码器将 Counterparty 和 Dogeparty 操作构建为该网络上的交易。留空即使用默认值。',
        'tokenDetail.actions.explorerTitle': '在 Tokenscan 上打开 {tick}',
    }),
});

export const LOCALIZED_OVERRIDE_KEYS = Object.freeze([
    ...new Set(Object.values(LOCALE_MESSAGE_OVERRIDES).flatMap(Object.keys)),
]);

const PRODUCT_PHRASES = Object.freeze([
    ['XChain Wallet', 'PartyWallet'],
    ['XChain Platform', 'PartyWallet'],
    ['XChain platform', 'PartyWallet'],
    ['XChain', 'PartyWallet'],
    ['إكس تشين', 'PartyWallet'],
]);

const PRESERVED_COMPATIBILITY_KEYS = new Set([
    'scan.error.unknownXchainIntent',
]);

/** Apply the English rules inside pseudo-RTL's display markers. */
function brandPseudoRtlMessages(messages) {
    const open = '\u200f⟦';
    const close = '⟧';
    return Object.fromEntries(Object.entries(messages).map(([key, value]) => {
        if (typeof value !== 'string' || !value.startsWith(open) || !value.endsWith(close)) {
            return [key, value];
        }
        const inner = value.slice(open.length, -close.length);
        const branded = brandEnglishMessages({ [key]: inner });
        return [key, `${open}${branded[key]}${close}`];
    }));
}

/** Return a branded copy of one flat translated message catalog. */
export function brandLocaleMessages(locale, messages) {
    if (locale === 'en') return brandEnglishMessages(messages);
    if (locale === 'pseudo-rtl') return brandPseudoRtlMessages(messages);
    const overrides = LOCALE_MESSAGE_OVERRIDES[locale] || {};
    const branded = Object.fromEntries(Object.entries(messages).map(([key, value]) => {
        if (typeof value !== 'string' || PRESERVED_COMPATIBILITY_KEYS.has(key)) {
            return [key, value];
        }
        let text = value
            .replaceAll('docs.xchain.io', 'partywallet.io')
            .replaceAll('المستندات.xchain.io', 'partywallet.io')
            .replaceAll('إكس تشين:', 'partywallet:');
        for (const [source, replacement] of PRODUCT_PHRASES) {
            text = text.replaceAll(source, replacement);
        }
        return [key, text];
    }));
    return Object.assign(branded, overrides);
}
