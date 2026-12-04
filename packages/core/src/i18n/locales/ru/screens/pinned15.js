// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

const messages = {
    'screen.PreflightPanel.partialBatchApproval': 'Сеть приняла эту транзакцию, но подтвердила не все команды (подтверждено {accepted} из {total}). Остальные команды не получили подтверждения сети.',
    'screen.PreflightPanel.networkVerdictUnavailable': 'Вердикт сети не был получен, поэтому выполнены только локальные проверки. Это не является подтверждением сети.',
    'screen.PreflightPanel.commandUnjudged': 'Сеть не проверила эту команду, поэтому она покрыта только локальными проверками. Это не является подтверждением команды сетью.',
    'screen.PreflightPanel.oracleFeesUnverified': 'Для этого пакета требуется оплата услуг оракула, но предварительная проверка не может подтвердить её покрытие. Перед подписанием проверьте суммы ниже.',
    'screen.issueTokenForm.initialMintExceedsSupply': 'Первоначально создаваемое количество не может превышать максимальный объём предложения.',
    'screen.issueTokenForm.maxMintAddressBelowTransaction': 'Максимальное создаваемое количество на адрес не может быть меньше максимального количества на транзакцию.',
    'screen.issueTokenForm.invalidOwnershipAddress': 'Адрес передачи права собственности недопустим в активной сети.',
    'screen.issueTokenForm.invalidInitialMintDestination': 'Адрес назначения первоначально создаваемых токенов недопустим в активной сети.',
    'screen.issueTokenForm.parentOwnershipUnconfirmed': 'Не удалось подтвердить, что токен {parent} принадлежит этому кошельку. Проверьте тикер и подключение, затем повторите попытку.',
    'screen.issueTokenForm.parentNotOwned': 'Этот кошелёк не владеет токеном {parent}. Создать подтокен может только владелец родительского токена.',
};

export default messages;
