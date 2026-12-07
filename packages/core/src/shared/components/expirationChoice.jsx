// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ClockIcon, PencilIcon } from '../../ui/icons/index.jsx';
import { Input } from '../../ui/Input.jsx';
import { Select } from '../../ui/Select.jsx';
import { t } from '../../i18n/index.js';
import '../../i18n/locales/en/components.js';
// PartyWallet fork seam: use the protocol composer's measured expiry limits.
import { partyOrderExpirationForChain } from '../../../../party/src/fields/protocolFields.js';

/**
 * The Expiration choice on the trade forms' terms (Swap, Create Order,
 * Cross-Chain Swap, Cross-Chain Order, Dispenser): common terms plus "Expire
 * at a specific time", as the standard icon dropdown (G44), never radio
 * buttons. The Expires date and time always shows beside it and follows the
 * choice (operator 2026-11-13); editing it switches the choice to the
 * specific time.
 *
 * The shared default is 3 months unless a caller supplies protocol-specific
 * options. It sends no EXPIRATION so the receiving composer applies the window.
 */
export const EXPIRATION_FREE_DAYS = 90;
const DAY_SECONDS = 86400;

const PRESET_DAYS = Object.freeze({ default: 90, '1m': 30, '3m': 90, '6m': 180, '9m': 270, '1y': 365 });

/** PartyWallet fork seam: preserve the shared terms shape over the C3 export. */
export function orderExpirationLimit(chainId) {
    const limit = partyOrderExpirationForChain(chainId);
    return limit ? {
        defaultBlocks: limit.defaultBlocks,
        maxBlocks: limit.capBlocks,
        blockSeconds: limit.blockSeconds,
    } : null;
}

/** PartyWallet fork seam: Convert the protocol default block window to wall time. */
export function defaultOrderExpirationSeconds(limit) {
    const defaultBlocks = Math.min(Number(limit?.defaultBlocks), Number(limit?.maxBlocks));
    const blockSeconds = Number(limit?.blockSeconds);
    if (!Number.isSafeInteger(defaultBlocks) || defaultBlocks < 1
        || !Number.isFinite(blockSeconds) || blockSeconds <= 0) return null;
    return defaultBlocks * blockSeconds;
}

export const EXPIRATION_OPTIONS = Object.freeze([
    { value: 'default', label: t('components.expiration.threeMonths'), icon: <ClockIcon /> },
    { value: '6m', label: t('components.expiration.sixMonths'), icon: <ClockIcon /> },
    { value: '9m', label: t('components.expiration.nineMonths'), icon: <ClockIcon /> },
    { value: '1y', label: t('components.expiration.oneYear'), icon: <ClockIcon /> },
    { value: 'custom', label: t('components.expiration.specificTime'), icon: <PencilIcon /> },
]);

// PartyWallet fork seam: fill the longer Dogeparty window with useful choices.
const DOGEPARTY_EXPIRATION_OPTIONS = Object.freeze([
    EXPIRATION_OPTIONS[0],
    { value: '1m', label: t('components.durationSlider.oneMonth'), icon: <ClockIcon /> },
    { value: '3m', label: t('components.expiration.threeMonths'), icon: <ClockIcon /> },
    ...EXPIRATION_OPTIONS.slice(1),
]);

/** Keep only named expiry presets that fit the protocol's block ceiling. */
export function expirationOptionsForLimit(limit) {
    const maxSeconds = Number(limit?.maxBlocks) * Number(limit?.blockSeconds);
    if (!Number.isFinite(maxSeconds) || maxSeconds <= 0) return EXPIRATION_OPTIONS;
    const defaultBlocks = Number(limit?.defaultBlocks);
    const options = Number(limit?.maxBlocks) === 129_600 && Number(limit?.blockSeconds) === 60
        ? DOGEPARTY_EXPIRATION_OPTIONS
        : EXPIRATION_OPTIONS;
    return options
        .filter((option) => {
            const days = PRESET_DAYS[option.value];
            return days === undefined || option.value === 'default' || days * DAY_SECONDS <= maxSeconds;
        })
        // PartyWallet fork seam: State the exact default block window the composer sends.
        .map((option) => (option.value === 'default'
            ? { ...option, label: Number.isSafeInteger(defaultBlocks) && defaultBlocks > 0
                ? t('party.createOrder.protocolDefaultBlocks', { blocks: defaultBlocks.toLocaleString() })
                : t('party.common.protocolDefault') }
            : option));
}

/** The days a preset runs for; null for 'custom'. */
export function expirationPresetDays(mode) {
    return PRESET_DAYS[mode] ?? null;
}

/** A Unix time as a datetime-local value, in local time to the minute. */
export function toLocalDateTimeInput(unixSeconds) {
    const d = new Date(unixSeconds * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The Expires value a preset sets, counted from now. */
export function presetExpiresInput(mode, nowSec = Math.floor(Date.now() / 1000), defaultSeconds = DAY_SECONDS * PRESET_DAYS.default) {
    const days = expirationPresetDays(mode);
    const seconds = mode === 'default' ? defaultSeconds : (days === null ? null : days * DAY_SECONDS);
    return Number.isFinite(seconds) && seconds > 0 ? toLocalDateTimeInput(nowSec + seconds) : '';
}

/**
 * The EXPIRATION the action carries: none for 'default' (the indexer's own
 * window), else the Expires field's time, in Unix seconds as a string.
 */
export function expirationParam(mode, input) {
    if (mode === 'default' || !String(input || '').trim()) return null;
    const ms = Date.parse(String(input).trim());
    return Number.isFinite(ms) ? String(Math.floor(ms / 1000)) : null;
}

/**
 * Whether the expiry sits inside the protocol's free period, so the
 * trade costs no protocol fee. The protocol rounds the days to the nearest
 * whole day, so 90.4 days is still free.
 */
export function expirationWithinFreePeriod(mode, input, nowSec = Math.floor(Date.now() / 1000)) {
    if (mode === 'default') return true;
    const param = expirationParam(mode, input);
    if (param === null) return false;
    return Math.round((Number(param) - nowSec) / DAY_SECONDS) <= EXPIRATION_FREE_DAYS;
}

/**
 * The Expiration dropdown and the always-shown Expires field.
 *
 * @param {object} props
 * @param {string} props.name           the dropdown's name
 * @param {string} props.mode           'default' | '6m' | '9m' | '1y' | 'custom'
 * @param {string} props.input          the Expires datetime-local value
 * @param {(mode: string, input: string) => void} props.onChange
 * @param {string} props.help           the Expiration tip
 * @param {string} [props.expiresHelp]  the Expires tip
 * @param {string} [props.id]           the Expires field's id
 * @param {typeof EXPIRATION_OPTIONS} [props.options] allowed expiry choices
 * @param {number | null} [props.defaultSeconds] protocol default duration
 */
export function ExpirationFields({ name, mode, input, onChange, help, expiresHelp, id, options = EXPIRATION_OPTIONS, defaultSeconds = DAY_SECONDS * PRESET_DAYS.default }) {
    // 'default' sends no time, so its Expires is shown from now each render.
    const shown = mode === 'default' ? presetExpiresInput('default', Math.floor(Date.now() / 1000), defaultSeconds) : input;
    return (
        <>
            <Select
                label={t('components.expiration.label')}
                help={help}
                name={name}
                value={mode}
                onChange={(event) => {
                    const next = event.target.value;
                    // A preset sets Expires; the specific time keeps what is there.
                    onChange(next, next === 'custom'
                        ? (shown || '')
                        : presetExpiresInput(next, Math.floor(Date.now() / 1000), defaultSeconds));
                }}
                options={options}
            />
            <Input
                id={id}
                label={t('components.expiration.expires')}
                type="datetime-local"
                help={expiresHelp || t('components.expiration.expiresHelp')}
                value={shown}
                onChange={(event) => onChange('custom', event.target.value)}
            />
        </>
    );
}
