// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

const messages = {
    'screen.PreflightPanel.partialBatchApproval': '网络接受了此交易，但未确认其中的每条命令（已确认 {accepted}/{total} 条）。其余命令未获得网络批准。',
    'screen.PreflightPanel.networkVerdictUnavailable': '未能获得网络判定，因此仅运行了本地检查。这并不代表网络批准。',
    'screen.PreflightPanel.commandUnjudged': '网络未判定此命令，因此仅有本地检查覆盖该命令。这并不代表网络批准此命令。',
    'screen.PreflightPanel.oracleFeesUnverified': '此批量操作欠有预言机使用费，预检无法确认这些费用是否已覆盖。签名前请确认下方金额。',
    'screen.issueTokenForm.initialMintExceedsSupply': '初始铸造量不能超过最大供应量。',
    'screen.issueTokenForm.maxMintAddressBelowTransaction': '每个地址的最大铸造量不能低于每笔交易的最大铸造量。',
    'screen.issueTokenForm.invalidOwnershipAddress': '所有权转移地址对当前网络无效。',
    'screen.issueTokenForm.invalidInitialMintDestination': '初始铸造量的目标地址对当前网络无效。',
    'screen.issueTokenForm.parentOwnershipUnconfirmed': '无法确认 {parent} 是此钱包拥有的代币。请检查代码和网络连接，然后重试。',
    'screen.issueTokenForm.parentNotOwned': '此钱包不拥有 {parent}。只有父代币的所有者才能创建子代币。',
};

export default messages;
