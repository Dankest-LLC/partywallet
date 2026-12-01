// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

export function partyAssetLongname(row) {
    const nested = row?.asset_info?.asset_longname;
    if (typeof nested === 'string' && nested.length > 0) return nested;
    const direct = row?.asset_longname;
    return typeof direct === 'string' && direct.length > 0 ? direct : null;
}

export function partySubassetDisplayTick(tick, displayName) {
    const asset = String(tick || '');
    const label = String(displayName || '');
    return /^A\d+$/.test(asset) && label.includes('.') ? label : asset.toUpperCase();
}

export function partyDisplayDecodedAsset(decoded, wireTick, displayTick) {
    if (!decoded || !wireTick || !displayTick || wireTick === displayTick) return decoded;
    return {
        ...decoded,
        summary: String(decoded.summary || '').replaceAll(wireTick, displayTick),
        details: (decoded.details || []).map((detail) => (
            /^token$/i.test(String(detail?.label || '')) && String(detail?.value || '') === wireTick
                ? { ...detail, value: displayTick }
                : detail
        )),
    };
}
