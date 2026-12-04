// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

const messages = {
    'screen.PreflightPanel.partialBatchApproval': 'ネットワークはこのトランザクションを受け入れましたが、すべてのコマンドを確認したわけではありません（{total}件中{accepted}件を確認）。残りはネットワークによる承認を受けていません。',
    'screen.PreflightPanel.networkVerdictUnavailable': 'ネットワークの判定を取得できなかったため、ローカル確認のみが実行されました。これはネットワークによる承認ではありません。',
    'screen.PreflightPanel.commandUnjudged': 'ネットワークはこのコマンドを判定していないため、ローカル確認のみが対象としています。これはこのコマンドに対するネットワークの承認ではありません。',
    'screen.PreflightPanel.oracleFeesUnverified': 'このバッチにはオラクル利用手数料の支払いがあり、事前確認ではその支払いを確認できません。署名前に以下の金額を確認してください。',
    'screen.issueTokenForm.initialMintExceedsSupply': '初回追加発行量は最大供給量を超えることができません。',
    'screen.issueTokenForm.maxMintAddressBelowTransaction': 'アドレスごとの最大追加発行量を取引ごとの最大追加発行量より小さくすることはできません。',
    'screen.issueTokenForm.invalidOwnershipAddress': '所有権の移転先アドレスは現在のネットワークでは無効です。',
    'screen.issueTokenForm.invalidInitialMintDestination': '初回追加発行分の送信先は現在のネットワークでは無効です。',
    'screen.issueTokenForm.parentOwnershipUnconfirmed': '{parent}がこのウォレットの所有するトークンであることを確認できませんでした。ティッカーと接続を確認して、もう一度お試しください。',
    'screen.issueTokenForm.parentNotOwned': 'このウォレットは{parent}を所有していません。サブトークンを作成できるのは親トークンの所有者だけです。',
};

export default messages;
