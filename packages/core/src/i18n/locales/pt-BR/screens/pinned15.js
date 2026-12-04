// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

const messages = {
    'screen.PreflightPanel.partialBatchApproval': 'A rede aceitou esta transação, mas NÃO confirmou todos os comandos nela ({accepted} de {total} confirmados). Os demais não têm aprovação da rede.',
    'screen.PreflightPanel.networkVerdictUnavailable': 'Não foi possível obter uma decisão da rede, então apenas as verificações locais foram executadas. Isso não é uma aprovação da rede.',
    'screen.PreflightPanel.commandUnjudged': 'A rede não avaliou este comando, então apenas as verificações locais o abrangem. Isso não é uma aprovação da rede para ele.',
    'screen.PreflightPanel.oracleFeesUnverified': 'Este lote deve taxas de uso do oráculo, e a verificação preliminar não consegue confirmar se elas estão cobertas. Confirme os valores abaixo antes de assinar.',
    'screen.issueTokenForm.initialMintExceedsSupply': 'A cunhagem inicial não pode ser maior que o fornecimento máximo.',
    'screen.issueTokenForm.maxMintAddressBelowTransaction': 'A cunhagem máxima por endereço não pode ser menor que a cunhagem máxima por transação.',
    'screen.issueTokenForm.invalidOwnershipAddress': 'O endereço de transferência de propriedade não é válido para a rede ativa.',
    'screen.issueTokenForm.invalidInitialMintDestination': 'O destino da cunhagem inicial não é válido para a rede ativa.',
    'screen.issueTokenForm.parentOwnershipUnconfirmed': 'Não foi possível confirmar que {parent} é um token desta carteira. Confira o ticker e a conexão e tente novamente.',
    'screen.issueTokenForm.parentNotOwned': 'Esta carteira não possui {parent}. Um subtoken só pode ser criado pelo proprietário do token pai.',
};

export default messages;
