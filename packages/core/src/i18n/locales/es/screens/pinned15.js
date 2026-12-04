// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

const messages = {
    'screen.PreflightPanel.partialBatchApproval': 'La red aceptó esta transacción, pero NO confirmó todos sus comandos ({accepted} de {total} confirmados). El resto no tiene aprobación de la red.',
    'screen.PreflightPanel.networkVerdictUnavailable': 'No se obtuvo un veredicto de la red, por lo que solo se realizaron comprobaciones locales. Esto no es una aprobación de la red.',
    'screen.PreflightPanel.commandUnjudged': 'La red no evaluó este comando, por lo que solo lo cubren las comprobaciones locales. Esto no constituye una aprobación de la red.',
    'screen.PreflightPanel.oracleFeesUnverified': 'Este lote debe comisiones de uso del oráculo cuya cobertura no puede comprobar la verificación previa. Confirma los importes siguientes antes de firmar.',
    'screen.issueTokenForm.initialMintExceedsSupply': 'La acuñación inicial no puede superar el suministro máximo.',
    'screen.issueTokenForm.maxMintAddressBelowTransaction': 'La acuñación máxima por dirección no puede ser inferior a la acuñación máxima por transacción.',
    'screen.issueTokenForm.invalidOwnershipAddress': 'La dirección de transferencia de propiedad no es válida para la red activa.',
    'screen.issueTokenForm.invalidInitialMintDestination': 'El destino de la acuñación inicial no es válido para la red activa.',
    'screen.issueTokenForm.parentOwnershipUnconfirmed': 'No se pudo confirmar que {parent} sea un token propiedad de esta cartera. Comprueba el ticker y tu conexión, e inténtalo de nuevo.',
    'screen.issueTokenForm.parentNotOwned': 'Esta cartera no posee {parent}. Solo el propietario del token principal puede crear un subtoken.',
};

export default messages;
