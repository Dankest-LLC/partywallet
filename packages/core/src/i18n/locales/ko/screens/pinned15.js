// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

const messages = {
    'screen.PreflightPanel.partialBatchApproval': '네트워크에서 이 거래를 수락했지만 모든 명령을 확인하지는 않았습니다({total}개 중 {accepted}개 확인). 나머지는 네트워크 승인을 받지 않았습니다.',
    'screen.PreflightPanel.networkVerdictUnavailable': '네트워크 판정을 받지 못해 로컬 검사만 실행되었습니다. 이는 네트워크 승인이 아닙니다.',
    'screen.PreflightPanel.commandUnjudged': '네트워크가 이 명령을 판정하지 않아 로컬 검사만 적용됩니다. 이는 이 명령에 대한 네트워크 승인이 아닙니다.',
    'screen.PreflightPanel.oracleFeesUnverified': '이 배치에는 사전 검사로 지불 여부를 확인할 수 없는 오라클 사용 수수료가 있습니다. 서명하기 전에 아래 금액을 확인하세요.',
    'screen.issueTokenForm.initialMintExceedsSupply': '초기 민트는 최대 공급량보다 클 수 없습니다.',
    'screen.issueTokenForm.maxMintAddressBelowTransaction': '주소당 최대 민트는 거래당 최대 민트보다 작을 수 없습니다.',
    'screen.issueTokenForm.invalidOwnershipAddress': '소유권 이전 주소가 현재 네트워크에 유효하지 않습니다.',
    'screen.issueTokenForm.invalidInitialMintDestination': '초기 민트 대상 주소가 현재 네트워크에 유효하지 않습니다.',
    'screen.issueTokenForm.parentOwnershipUnconfirmed': '{parent}이(가) 이 지갑이 소유한 토큰인지 확인할 수 없습니다. 티커와 연결을 확인한 후 다시 시도하세요.',
    'screen.issueTokenForm.parentNotOwned': '이 지갑은 {parent}을(를) 소유하지 않습니다. 하위 토큰은 상위 토큰 소유자만 생성할 수 있습니다.',
};

export default messages;
