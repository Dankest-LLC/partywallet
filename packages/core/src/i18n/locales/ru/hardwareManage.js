// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

const messages = {
    "hardwareManage.actionsList": "Действия с аппаратным кошельком",
    "hardwareManage.setActive": "Установить как активный кошелек",
    "hardwareManage.reconnect": "Восстановить соединение",
    "hardwareManage.reconnectLine": "Подключите и разблокируйте, чтобы использовать его снова.",
    "hardwareManage.rename": "Переименовать",
    "hardwareManage.renameLine": "Измените имя, отображаемое в этом приложении",
    "hardwareManage.accountsLine": "Просматривайте, добавляйте и редактируйте его учетные записи",
    "hardwareManage.unlink": "Отвязать",
    "hardwareManage.unlinkLine": "Удалите его из этого приложения, монеты останутся в безопасности.",
    "hardwareManage.detail.added": "Добавлено в это приложение",
    "hardwareManage.status.unlock": "Требуется разблокировка",
    "hardwareManage.balancesTitle": "Доступ к устройству",
    "hardwareManage.balancesNote": "Баланс виден без устройства, но для отправки устройство должно быть подключено.",
    "hardwareManage.addNetworkTitle": "Добавить сеть",
    "hardwareManage.addNetworkList": "Сети для добавления",
    "hardwareManage.addNetworkRow": "Добавить {network}",
    "hardwareManage.addNetworkLine": "Считать адрес с устройства {vendor}",
    "hardwareManage.addNetworkReading": "Чтение с устройства {vendor}.",
    "hardwareManage.addNetworkFailed": "Не удалось считать адрес с устройства {vendor}. Убедитесь, что оно подключено и разблокировано, затем повторите попытку.",
    "hardwareManage.waitingTitle": "Ожидающие сети",
    "hardwareManage.waitingList": "Сети ждут своего приложения",
    "hardwareManage.waitingNoticeTitle": "Учетная запись добавлена",
    "hardwareManage.waitingLine": "{nameState, select, named {Учетная запись {name} добавлена.} other {Учетная запись добавлена.}} Откройте на устройстве Ledger каждое указанное ниже приложение, чтобы добавить соответствующую сеть. Это также можно сделать позже на вкладке «Адреса» учетной записи.",
    "hardwareManage.unlinkTitle": "Отвязать кошелек",
    "hardwareManage.unlinkNoticeTitle": "Монеты остаются в безопасности",
    "hardwareManage.unlinkNoticeOne": "Из приложения будут удалены {name} и одна его учетная запись. Монеты останутся на устройстве {vendor}; чтобы снова увидеть их, подключите устройство в любое время.",
    "hardwareManage.unlinkNoticeMany": "Из приложения будут удалены {name} и его учетные записи ({count}). Монеты останутся на устройстве {vendor}; чтобы снова увидеть их, подключите устройство в любое время.",
    "hardwareManage.unlinkFailed": "Не удалось отвязать этот кошелек. Попробуйте еще раз.",
    "hardwareManage.unlinkUnavailable": "Отвязывание недоступно в этом приложении.",
};

export default messages;
