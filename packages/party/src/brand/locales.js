// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

import { PARTY_BRANDING_MESSAGES, brandEnglishMessages, PARTY_ORDER_MESSAGES } from './english.js';

// PartyWallet fork-only shared surfaces keep their copy outside upstream catalogs.
export const PARTY_FORK_MESSAGES = Object.freeze({
    ...PARTY_BRANDING_MESSAGES,
    ...PARTY_ORDER_MESSAGES,
    'party.actions.fairMint': 'Fair mint',
    'party.actions.fairMintDescription': 'Mint from an open Counterparty fair minter.',
    'party.actions.fairMintUnavailable': 'Fair mint is not available on {protocol}.',
    'party.actions.resetSupply': 'Reset supply',
    'party.actions.resetSupplyDescription': 'Replace the supply of an unlocked token you own.',
    'party.broadcast.feedValue': 'Feed value',
    'party.broadcast.feeFraction': 'Fee fraction',
    'party.broadcast.timestamp': 'Timestamp',
    'party.common.bytes': 'bytes',
    'party.common.memo': 'Memo',
    'party.common.protocolDefault': 'Protocol default',
    'party.compose.noFeeCoins': 'This address has no coins to pay the network fee. Receive some first, or choose an address that holds coins.',
    'party.createOrder.balanceLoading': 'Give balance is still loading. Wait before placing the order.',
    'party.destroy.tag': 'Tag',
    'party.dispenser.fiatAmountPerFill': 'Fiat amount per fill',
    'party.dividend.protocolFeeBalance': 'The protocol fee is {fee} {tick}, but this address holds {balance} {tick}.',
    'party.explorer.tokenscan': 'Tokenscan',
    'party.send.invalidPaymentAmount': 'This payment request contains an invalid amount.',
    'party.send.invalidPaymentToken': 'This payment request contains an invalid token.',
    'party.send.memoFormat': 'Memo format',
    'party.send.paymentLinkFilled': 'Payment details filled from the pasted payment link.',
    'party.send.rawHex': 'Raw hex',
    'party.send.text': 'Text',
    'party.sweep.hexMemo': 'Hex memo',
    'party.sweep.hexMemoHelp': 'Treat the memo as hexadecimal bytes instead of text.',
    'party.tokenAdmin.everythingLockedForProtocol': 'Everything is already locked for this protocol.',
    'party.tokenAdmin.lockDescriptionLast': 'Lock the description last. Counterparty will not allow any more token changes after it is locked.',
});

const PSEUDO_RTL_OPEN = '\u200f⟦';
const PSEUDO_RTL_CLOSE = '⟧';

export const PSEUDO_RTL_MESSAGE_OVERRIDES = Object.freeze({
    'screen.scanRoute.pasteHelp': `${PSEUDO_RTL_OPEN}Paste a partywallet:, counterparty:, dogeparty:, freewallet:, or dogewallet: link; a bitcoin: or dogecoin: payment link; an address; or a transaction code. The wallet will identify it and open the matching next step.${PSEUDO_RTL_CLOSE}`,
});

const PARTY_MESSAGE_ALIASES = Object.freeze({
    'migration.defaultWalletName': 'party.migration.defaultWalletName',
    'migration.encryptingWallet': 'party.migration.encryptingWallet',
    'migration.whyUpgrade': 'party.migration.whyUpgrade',
    'settings.backup.saveTheWalletAddressesLabels': 'party.settings.backup.exportDescription',
    'settings.backup.httpsExampleComMyBackup': 'party.settings.backup.exampleUrl',
});

function aliasedPartyMessages(messages) {
    return Object.fromEntries(Object.entries(PARTY_MESSAGE_ALIASES).map(([key, partyKey]) => (
        [key, messages[partyKey]]
    )));
}

const pseudoRtlForkMessages = Object.freeze(Object.fromEntries(
    Object.entries(PARTY_FORK_MESSAGES).map(([key, value]) => [
        key,
        `${PSEUDO_RTL_OPEN}${value}${PSEUDO_RTL_CLOSE}`,
    ]),
));

// Fork-only translations stay here so upstream locale catalogs remain mergeable.
export const PARTY_FORK_TRANSLATIONS = Object.freeze({
    ar: Object.freeze({
        'party.migration.defaultWalletName': 'محفظة استرداد PartyWallet',
        'party.migration.encryptingWallet': 'تقوم PartyWallet بتشفير المحفظة الجديدة بكلمة المرور الخاصة بك. قد يستغرق هذا دقيقة واحدة على بعض الأجهزة. أبقِ التطبيق مفتوحًا. تظل محفظتك القديمة دون تغيير.',
        'party.migration.whyUpgrade': 'يؤدي هذا إلى إنشاء محفظة جديدة تحتوي على عبارة استرداد قياسية وعناوين جديدة. اكتب العبارة الجديدة، ثم انقل رموزك المميزة من المحفظة القديمة إلى المحفظة الجديدة. العملات (BTC وDOGE) لا تتحرك إلا عندما ترسلها بنفسك، لذا احتفظ ببعضها لرسوم الشبكة. تبقى المحفظة القديمة على هذا الجهاز دون تغيير.',
        'party.settings.backup.exportDescription': 'احفظ المحفظة والعناوين والتسميات وجهات الاتصال والإعدادات والمعاملات المعلقة في ملف .partywallet مشفر يتطلب كلمة مرور منفصلة للنسخة الاحتياطية.',
        'party.settings.backup.exampleUrl': 'https://example.com/my-backup.partywallet',
        'party.actions.fairMint': 'سكّ عادل',
        'party.actions.fairMintDescription': 'اسكك الرموز من مُنشئ سكّ عادل مفتوح على Counterparty.',
        'party.actions.fairMintUnavailable': 'السكّ العادل غير متاح على {protocol}.',
        'party.actions.resetSupply': 'إعادة ضبط المعروض',
        'party.actions.resetSupplyDescription': 'استبدل معروض رمز مميز غير مقفل تملكه.',
        'party.broadcast.feedValue': 'قيمة التغذية',
        'party.broadcast.feeFraction': 'نسبة الرسوم',
        'party.broadcast.timestamp': 'الطابع الزمني',
        'party.common.bytes': 'بايت',
        'party.common.memo': 'مذكرة',
        'party.common.protocolDefault': 'الإعداد الافتراضي للبروتوكول',
        'party.compose.noFeeCoins': 'لا توجد في هذا العنوان عملات لدفع رسوم الشبكة. استلم بعضها أولاً، أو اختر عنواناً يحتوي على عملات.',
        'party.createOrder.balanceLoading': 'لا يزال رصيد الأصل المعروض قيد التحميل. انتظر قبل تقديم الطلب.',
        'party.createOrder.dogepartyMinimum': 'يجب ألا يقل مبلغ DOGE عن 1 DOGE.',
        'party.createOrder.protocolDefaultBlocks': 'الإعداد الافتراضي للبروتوكول ({blocks} كتلة)',
        'party.destroy.tag': 'وسم',
        'party.dispenser.fiatAmountPerFill': 'مبلغ العملة الورقية لكل عملية شراء',
        'party.dividend.protocolFeeBalance': 'رسوم البروتوكول هي {fee} {tick}، لكن هذا العنوان يحتوي على {balance} {tick}.',
        'party.explorer.tokenscan': 'Tokenscan',
        'party.send.invalidPaymentAmount': 'يحتوي طلب الدفع هذا على مبلغ غير صالح.',
        'party.send.invalidPaymentToken': 'يحتوي طلب الدفع هذا على رمز مميز غير صالح.',
        'party.send.memoFormat': 'تنسيق المذكرة',
        'party.send.paymentLinkFilled': 'تم ملء تفاصيل الدفع من رابط الدفع الملصق.',
        'party.send.rawHex': 'قيمة سداسية عشرية خام',
        'party.send.text': 'نص',
        'party.sweep.hexMemo': 'مذكرة سداسية عشرية',
        'party.sweep.hexMemoHelp': 'عامل المذكرة كبايتات سداسية عشرية بدلاً من النص.',
        'party.tokenAdmin.everythingLockedForProtocol': 'جميع الإعدادات مقفلة بالفعل لهذا البروتوكول.',
        'party.tokenAdmin.lockDescriptionLast': 'اقفل الوصف أخيرًا. لن يسمح Counterparty بأي تغييرات أخرى على الرمز المميز بعد قفله.',
    }),
    es: Object.freeze({
        'party.migration.defaultWalletName': 'Cartera de recuperación de PartyWallet',
        'party.migration.encryptingWallet': 'PartyWallet está cifrando la nueva cartera con tu contraseña. En algunos dispositivos puede tardar un minuto. Mantén abierta la aplicación. Tu cartera antigua no se modificará.',
        'party.migration.whyUpgrade': 'Esto crea una cartera nueva con una frase de recuperación estándar y direcciones nuevas. Anota la nueva frase y después mueve tus tokens de la cartera antigua a la nueva. Las monedas (BTC y DOGE) solo se mueven cuando las envías tú, así que conserva algunas para las comisiones de red. La cartera antigua permanece sin cambios en este dispositivo.',
        'party.settings.backup.exportDescription': 'Guarda la cartera, las direcciones, las etiquetas, los contactos, los ajustes y las transacciones pendientes en un archivo .partywallet cifrado que requiere su propia contraseña de copia de seguridad.',
        'party.settings.backup.exampleUrl': 'https://example.com/my-backup.partywallet',
        'party.actions.fairMint': 'Acuñación justa',
        'party.actions.fairMintDescription': 'Acuña desde un acuñador justo abierto de Counterparty.',
        'party.actions.fairMintUnavailable': 'La acuñación justa no está disponible en {protocol}.',
        'party.actions.resetSupply': 'Restablecer suministro',
        'party.actions.resetSupplyDescription': 'Sustituye el suministro de un token desbloqueado que posees.',
        'party.broadcast.feedValue': 'Valor del feed',
        'party.broadcast.feeFraction': 'Fracción de la comisión',
        'party.broadcast.timestamp': 'Marca de tiempo',
        'party.common.bytes': 'bytes',
        'party.common.memo': 'Memo',
        'party.common.protocolDefault': 'Valor predeterminado del protocolo',
        'party.compose.noFeeCoins': 'Esta dirección no tiene monedas para pagar la comisión de red. Recibe algunas primero o elige una dirección que tenga monedas.',
        'party.createOrder.balanceLoading': 'El saldo que entregas todavía se está cargando. Espera antes de crear la orden.',
        'party.createOrder.dogepartyMinimum': 'El importe de DOGE debe ser de al menos 1 DOGE.',
        'party.createOrder.protocolDefaultBlocks': 'Valor predeterminado del protocolo ({blocks} bloques)',
        'party.destroy.tag': 'Etiqueta',
        'party.dispenser.fiatAmountPerFill': 'Importe en moneda fiduciaria por ejecución',
        'party.dividend.protocolFeeBalance': 'La comisión de protocolo es de {fee} {tick}, pero esta dirección tiene {balance} {tick}.',
        'party.explorer.tokenscan': 'Tokenscan',
        'party.send.invalidPaymentAmount': 'Esta solicitud de pago contiene un importe no válido.',
        'party.send.invalidPaymentToken': 'Esta solicitud de pago contiene un token no válido.',
        'party.send.memoFormat': 'Formato del memo',
        'party.send.paymentLinkFilled': 'Se han completado los datos de pago a partir del enlace pegado.',
        'party.send.rawHex': 'Hexadecimal sin procesar',
        'party.send.text': 'Texto',
        'party.sweep.hexMemo': 'Memo hexadecimal',
        'party.sweep.hexMemoHelp': 'Interpreta el memo como bytes hexadecimales en lugar de texto.',
        'party.tokenAdmin.everythingLockedForProtocol': 'Todo lo que permite bloquear este protocolo ya está bloqueado.',
        'party.tokenAdmin.lockDescriptionLast': 'Bloquea la descripción al final. Counterparty no permitirá más cambios en el token después de bloquearla.',
    }),
    ja: Object.freeze({
        'party.migration.defaultWalletName': 'PartyWalletリカバリーウォレット',
        'party.migration.encryptingWallet': 'PartyWalletが新しいウォレットをパスワードで暗号化しています。一部のデバイスでは1分ほどかかる場合があります。アプリを開いたままにしてください。従来のウォレットは変更されません。',
        'party.migration.whyUpgrade': '標準リカバリーフレーズと新しいアドレスを使う新しいウォレットを作成します。新しいフレーズを書き留めた後、古いウォレットから新しいウォレットへトークンを移動します。コイン（BTCとDOGE）は自分で送信した場合にのみ移動するため、ネットワーク手数料用に一部を残してください。古いウォレットは変更されず、このデバイスに残ります。',
        'party.settings.backup.exportDescription': 'ウォレット、アドレス、ラベル、連絡先、設定、保留中のトランザクションを、専用のバックアップパスワードが必要な暗号化.partywalletファイルに保存します。',
        'party.settings.backup.exampleUrl': 'https://example.com/my-backup.partywallet',
        'party.actions.fairMint': 'フェアミント',
        'party.actions.fairMintDescription': 'Counterpartyの公開フェアミンターからミントします。',
        'party.actions.fairMintUnavailable': '{protocol}ではフェアミントを利用できません。',
        'party.actions.resetSupply': '供給量をリセット',
        'party.actions.resetSupplyDescription': '所有するロックされていないトークンの供給量を置き換えます。',
        'party.broadcast.feedValue': 'フィード値',
        'party.broadcast.feeFraction': '手数料比率',
        'party.broadcast.timestamp': 'タイムスタンプ',
        'party.common.bytes': 'バイト',
        'party.common.memo': 'メモ',
        'party.common.protocolDefault': 'プロトコルのデフォルト',
        'party.compose.noFeeCoins': 'このアドレスにはネットワーク手数料を支払うコインがありません。まずコインを受け取るか、コインを保有するアドレスを選択してください。',
        'party.createOrder.balanceLoading': '提示する残高はまだ読み込み中です。注文を出す前にお待ちください。',
        'party.createOrder.dogepartyMinimum': 'DOGEの金額は1 DOGE以上である必要があります。',
        'party.createOrder.protocolDefaultBlocks': 'プロトコルのデフォルト（{blocks}ブロック）',
        'party.destroy.tag': 'タグ',
        'party.dispenser.fiatAmountPerFill': '法定通貨建ての1回分の金額',
        'party.dividend.protocolFeeBalance': 'プロトコル手数料は{fee} {tick}ですが、このアドレスの残高は{balance} {tick}です。',
        'party.explorer.tokenscan': 'Tokenscan',
        'party.send.invalidPaymentAmount': 'この支払いリクエストに無効な金額が含まれています。',
        'party.send.invalidPaymentToken': 'この支払いリクエストに無効なトークンが含まれています。',
        'party.send.memoFormat': 'メモの形式',
        'party.send.paymentLinkFilled': '貼り付けた支払いリンクから支払い情報を入力しました。',
        'party.send.rawHex': '生の16進数',
        'party.send.text': 'テキスト',
        'party.sweep.hexMemo': '16進数メモ',
        'party.sweep.hexMemoHelp': 'メモをテキストではなく16進数バイトとして扱います。',
        'party.tokenAdmin.everythingLockedForProtocol': 'このプロトコルで設定可能な項目はすべてロック済みです。',
        'party.tokenAdmin.lockDescriptionLast': '説明は最後にロックしてください。ロックすると、Counterpartyではトークンを一切変更できなくなります。',
    }),
    ko: Object.freeze({
        'party.migration.defaultWalletName': 'PartyWallet 복구 지갑',
        'party.migration.encryptingWallet': 'PartyWallet이 비밀번호로 새 지갑을 암호화하고 있습니다. 일부 기기에서는 1분 정도 걸릴 수 있습니다. 앱을 열어 두세요. 기존 지갑은 변경되지 않습니다.',
        'party.migration.whyUpgrade': '표준 복구 문구와 새 주소로 새 지갑을 만듭니다. 새 문구를 적은 다음 기존 지갑의 토큰을 새 지갑으로 옮깁니다. 코인(BTC와 DOGE)은 직접 보낼 때만 이동하므로 네트워크 수수료용 코인을 일부 남겨 두세요. 기존 지갑은 이 기기에서 변경되지 않습니다.',
        'party.settings.backup.exportDescription': '지갑, 주소, 라벨, 연락처, 설정, 대기 중인 거래를 별도의 백업 비밀번호가 필요한 암호화된 .partywallet 파일로 저장합니다.',
        'party.settings.backup.exampleUrl': 'https://example.com/my-backup.partywallet',
        'party.actions.fairMint': '공정 민팅',
        'party.actions.fairMintDescription': '열려 있는 Counterparty 공정 민터에서 민팅합니다.',
        'party.actions.fairMintUnavailable': '{protocol}에서는 공정 민팅을 사용할 수 없습니다.',
        'party.actions.resetSupply': '공급량 재설정',
        'party.actions.resetSupplyDescription': '내가 소유한 잠금되지 않은 토큰의 공급량을 교체합니다.',
        'party.broadcast.feedValue': '피드 값',
        'party.broadcast.feeFraction': '수수료 비율',
        'party.broadcast.timestamp': '타임스탬프',
        'party.common.bytes': '바이트',
        'party.common.memo': '메모',
        'party.common.protocolDefault': '프로토콜 기본값',
        'party.compose.noFeeCoins': '이 주소에는 네트워크 수수료를 지불할 코인이 없습니다. 먼저 코인을 받거나 코인을 보유한 주소를 선택하세요.',
        'party.createOrder.balanceLoading': '제공 잔액을 아직 불러오는 중입니다. 주문을 내기 전에 기다리세요.',
        'party.createOrder.dogepartyMinimum': 'DOGE 금액은 1 DOGE 이상이어야 합니다.',
        'party.createOrder.protocolDefaultBlocks': '프로토콜 기본값({blocks}블록)',
        'party.destroy.tag': '태그',
        'party.dispenser.fiatAmountPerFill': '1회 구매당 법정화폐 금액',
        'party.dividend.protocolFeeBalance': '프로토콜 수수료는 {fee} {tick}이지만 이 주소에는 {balance} {tick}이 있습니다.',
        'party.explorer.tokenscan': 'Tokenscan',
        'party.send.invalidPaymentAmount': '이 결제 요청에 잘못된 금액이 포함되어 있습니다.',
        'party.send.invalidPaymentToken': '이 결제 요청에 잘못된 토큰이 포함되어 있습니다.',
        'party.send.memoFormat': '메모 형식',
        'party.send.paymentLinkFilled': '붙여 넣은 결제 링크에서 결제 정보를 채웠습니다.',
        'party.send.rawHex': '원시 16진수',
        'party.send.text': '텍스트',
        'party.sweep.hexMemo': '16진수 메모',
        'party.sweep.hexMemoHelp': '메모를 텍스트가 아닌 16진수 바이트로 처리합니다.',
        'party.tokenAdmin.everythingLockedForProtocol': '이 프로토콜에서 지원하는 항목은 이미 모두 잠겼습니다.',
        'party.tokenAdmin.lockDescriptionLast': '설명은 마지막에 잠그세요. 잠그면 Counterparty에서는 토큰을 더 이상 변경할 수 없습니다.',
    }),
    'pt-BR': Object.freeze({
        'party.migration.defaultWalletName': 'Carteira de recuperação PartyWallet',
        'party.migration.encryptingWallet': 'A PartyWallet está criptografando a nova carteira com sua senha. Isso pode levar um minuto em alguns dispositivos. Mantenha o aplicativo aberto. Sua carteira antiga permanece inalterada.',
        'party.migration.whyUpgrade': 'Isso cria uma nova carteira com uma frase de recuperação padrão e novos endereços. Anote a nova frase e depois mova seus tokens da carteira antiga para a nova. As moedas (BTC e DOGE) só são movidas quando você mesmo as envia, então guarde algumas para as taxas de rede. A carteira antiga permanece inalterada neste dispositivo.',
        'party.settings.backup.exportDescription': 'Salve a carteira, os endereços, os rótulos, os contatos, as configurações e as transações pendentes em um arquivo .partywallet criptografado, que exige uma senha de backup separada.',
        'party.settings.backup.exampleUrl': 'https://example.com/my-backup.partywallet',
        'party.actions.fairMint': 'Cunhagem justa',
        'party.actions.fairMintDescription': 'Cunhe por meio de um cunhador justo aberto da Counterparty.',
        'party.actions.fairMintUnavailable': 'A cunhagem justa não está disponível na {protocol}.',
        'party.actions.resetSupply': 'Redefinir oferta',
        'party.actions.resetSupplyDescription': 'Substitua a oferta de um token desbloqueado que você possui.',
        'party.broadcast.feedValue': 'Valor do feed',
        'party.broadcast.feeFraction': 'Fração da taxa',
        'party.broadcast.timestamp': 'Carimbo de data e hora',
        'party.common.bytes': 'bytes',
        'party.common.memo': 'Memo',
        'party.common.protocolDefault': 'Padrão do protocolo',
        'party.compose.noFeeCoins': 'Este endereço não tem moedas para pagar a taxa de rede. Primeiro, receba algumas ou escolha um endereço que tenha moedas.',
        'party.createOrder.balanceLoading': 'O saldo oferecido ainda está sendo carregado. Aguarde antes de criar a ordem.',
        'party.createOrder.dogepartyMinimum': 'O valor em DOGE deve ser de pelo menos 1 DOGE.',
        'party.createOrder.protocolDefaultBlocks': 'Padrão do protocolo ({blocks} blocos)',
        'party.destroy.tag': 'Etiqueta',
        'party.dispenser.fiatAmountPerFill': 'Valor em moeda fiduciária por compra',
        'party.dividend.protocolFeeBalance': 'A taxa de protocolo é de {fee} {tick}, mas este endereço tem {balance} {tick}.',
        'party.explorer.tokenscan': 'Tokenscan',
        'party.send.invalidPaymentAmount': 'Esta solicitação de pagamento contém um valor inválido.',
        'party.send.invalidPaymentToken': 'Esta solicitação de pagamento contém um token inválido.',
        'party.send.memoFormat': 'Formato do memo',
        'party.send.paymentLinkFilled': 'Os dados de pagamento foram preenchidos a partir do link colado.',
        'party.send.rawHex': 'Hexadecimal bruto',
        'party.send.text': 'Texto',
        'party.sweep.hexMemo': 'Memo hexadecimal',
        'party.sweep.hexMemoHelp': 'Interprete o memo como bytes hexadecimais em vez de texto.',
        'party.tokenAdmin.everythingLockedForProtocol': 'Tudo que este protocolo permite bloquear já está bloqueado.',
        'party.tokenAdmin.lockDescriptionLast': 'Bloqueie a descrição por último. Depois que ela for bloqueada, a Counterparty não permitirá nenhuma outra alteração no token.',
    }),
    ru: Object.freeze({
        'party.migration.defaultWalletName': 'Кошелёк восстановления PartyWallet',
        'party.migration.encryptingWallet': 'PartyWallet шифрует новый кошелёк вашим паролем. На некоторых устройствах это может занять минуту. Не закрывайте приложение. Ваш старый кошелёк останется без изменений.',
        'party.migration.whyUpgrade': 'При этом создаётся новый кошелёк со стандартной фразой восстановления и новыми адресами. Запишите новую фразу, затем переместите токены из старого кошелька в новый. Монеты (BTC и DOGE) перемещаются только при отдельной отправке, поэтому оставьте часть для комиссий сети. Старый кошелёк останется на этом устройстве без изменений.',
        'party.settings.backup.exportDescription': 'Сохраните кошелёк, адреса, метки, контакты, настройки и ожидающие транзакции в зашифрованном файле .partywallet, для которого нужен отдельный пароль резервной копии.',
        'party.settings.backup.exampleUrl': 'https://example.com/my-backup.partywallet',
        'party.actions.fairMint': 'Справедливый минт',
        'party.actions.fairMintDescription': 'Выпустить токены через открытый справедливый минтер Counterparty.',
        'party.actions.fairMintUnavailable': 'Справедливый минт недоступен в {protocol}.',
        'party.actions.resetSupply': 'Сбросить предложение',
        'party.actions.resetSupplyDescription': 'Заменить предложение принадлежащего вам разблокированного токена.',
        'party.broadcast.feedValue': 'Значение фида',
        'party.broadcast.feeFraction': 'Доля комиссии',
        'party.broadcast.timestamp': 'Временная метка',
        'party.common.bytes': 'байт',
        'party.common.memo': 'Мемо',
        'party.common.protocolDefault': 'Значение по умолчанию для протокола',
        'party.compose.noFeeCoins': 'На этом адресе нет монет для оплаты комиссии сети. Сначала получите монеты или выберите адрес, на котором они есть.',
        'party.createOrder.balanceLoading': 'Отдаваемый баланс еще загружается. Дождитесь загрузки, прежде чем размещать ордер.',
        'party.createOrder.dogepartyMinimum': 'Сумма DOGE должна быть не менее 1 DOGE.',
        'party.createOrder.protocolDefaultBlocks': 'Значение протокола по умолчанию ({blocks} блоков)',
        'party.destroy.tag': 'Тег',
        'party.dispenser.fiatAmountPerFill': 'Сумма в фиатной валюте за одну покупку',
        'party.dividend.protocolFeeBalance': 'Комиссия протокола составляет {fee} {tick}, но на этом адресе только {balance} {tick}.',
        'party.explorer.tokenscan': 'Tokenscan',
        'party.send.invalidPaymentAmount': 'Этот платежный запрос содержит недопустимую сумму.',
        'party.send.invalidPaymentToken': 'Этот платежный запрос содержит недопустимый токен.',
        'party.send.memoFormat': 'Формат мемо',
        'party.send.paymentLinkFilled': 'Платежные данные заполнены из вставленной ссылки.',
        'party.send.rawHex': 'Необработанный hex-код',
        'party.send.text': 'Текст',
        'party.sweep.hexMemo': 'Шестнадцатеричное мемо',
        'party.sweep.hexMemoHelp': 'Считать мемо шестнадцатеричными байтами, а не текстом.',
        'party.tokenAdmin.everythingLockedForProtocol': 'Все доступные в этом протоколе параметры уже заблокированы.',
        'party.tokenAdmin.lockDescriptionLast': 'Заблокируйте описание в последнюю очередь. После этого Counterparty больше не позволит изменять токен.',
    }),
    'zh-CN': Object.freeze({
        'party.migration.defaultWalletName': 'PartyWallet 恢复钱包',
        'party.migration.encryptingWallet': 'PartyWallet 正在使用您的密码加密新钱包。在某些设备上可能需要一分钟。请保持应用打开。您的旧版钱包不会改变。',
        'party.migration.whyUpgrade': '这会创建一个使用标准助记词和新地址的新钱包。请抄写新助记词，然后将代币从旧钱包移入新钱包。币（BTC 和 DOGE）只有在您自行发送时才会移动，因此请保留一些用于支付网络费用。旧钱包会原样保留在此设备上。',
        'party.settings.backup.exportDescription': '将钱包、地址、标签、联系人、设置和待处理交易保存到加密的 .partywallet 文件中。该文件需要单独的备份密码。',
        'party.settings.backup.exampleUrl': 'https://example.com/my-backup.partywallet',
        'party.actions.fairMint': '公平铸造',
        'party.actions.fairMintDescription': '从开放的 Counterparty 公平铸造器中铸造。',
        'party.actions.fairMintUnavailable': '{protocol} 不支持公平铸造。',
        'party.actions.resetSupply': '重置供应量',
        'party.actions.resetSupplyDescription': '替换您所拥有的未锁定代币的供应量。',
        'party.broadcast.feedValue': '数据源值',
        'party.broadcast.feeFraction': '费用比例',
        'party.broadcast.timestamp': '时间戳',
        'party.common.bytes': '字节',
        'party.common.memo': '备注',
        'party.common.protocolDefault': '协议默认值',
        'party.compose.noFeeCoins': '此地址没有可用于支付网络手续费的币。请先接收一些币，或选择一个持有币的地址。',
        'party.createOrder.balanceLoading': '支付余额仍在加载中。请等待加载完成后再下单。',
        'party.createOrder.dogepartyMinimum': 'DOGE 金额必须至少为 1 DOGE。',
        'party.createOrder.protocolDefaultBlocks': '协议默认值（{blocks} 个区块）',
        'party.destroy.tag': '标签',
        'party.dispenser.fiatAmountPerFill': '每次成交的法币金额',
        'party.dividend.protocolFeeBalance': '协议费用为{fee} {tick}，但此地址仅持有{balance} {tick}。',
        'party.explorer.tokenscan': 'Tokenscan',
        'party.send.invalidPaymentAmount': '此付款请求包含无效金额。',
        'party.send.invalidPaymentToken': '此付款请求包含无效代币。',
        'party.send.memoFormat': '备注格式',
        'party.send.paymentLinkFilled': '已根据粘贴的付款链接填写付款详情。',
        'party.send.rawHex': '原始十六进制',
        'party.send.text': '文本',
        'party.sweep.hexMemo': '十六进制备注',
        'party.sweep.hexMemoHelp': '将备注视为十六进制字节而不是文本。',
        'party.tokenAdmin.everythingLockedForProtocol': '此协议支持的锁定项均已锁定。',
        'party.tokenAdmin.lockDescriptionLast': '最后再锁定说明。锁定后，Counterparty 将不再允许更改该代币。',
    }),
    'pseudo-rtl': pseudoRtlForkMessages,
});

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
    const branded = Object.fromEntries(Object.entries(messages).map(([key, value]) => {
        if (typeof value !== 'string'
            || !value.startsWith(PSEUDO_RTL_OPEN)
            || !value.endsWith(PSEUDO_RTL_CLOSE)) {
            return [key, value];
        }
        const inner = value.slice(PSEUDO_RTL_OPEN.length, -PSEUDO_RTL_CLOSE.length);
        const branded = brandEnglishMessages({ [key]: inner });
        return [key, `${PSEUDO_RTL_OPEN}${branded[key]}${PSEUDO_RTL_CLOSE}`];
    }));
    return Object.assign(branded, PSEUDO_RTL_MESSAGE_OVERRIDES);
}

/** Return a branded copy of one flat translated message catalog. */
export function brandLocaleMessages(locale, messages) {
    if (locale === 'en') {
        return Object.assign(
            brandEnglishMessages(messages),
            aliasedPartyMessages(PARTY_FORK_MESSAGES),
            PARTY_FORK_MESSAGES,
        );
    }
    if (locale === 'pseudo-rtl') {
        return Object.assign(
            brandPseudoRtlMessages(messages),
            aliasedPartyMessages(PARTY_FORK_TRANSLATIONS['pseudo-rtl']),
            PARTY_FORK_TRANSLATIONS['pseudo-rtl'],
        );
    }
    const overrides = LOCALE_MESSAGE_OVERRIDES[locale] || {};
    const forkMessages = PARTY_FORK_TRANSLATIONS[locale] || {};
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
    return Object.assign(branded, aliasedPartyMessages(forkMessages), forkMessages, overrides);
}
