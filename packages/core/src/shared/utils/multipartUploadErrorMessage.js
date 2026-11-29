// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { t } from '../../i18n/index.js';
import '../../i18n/locales/en/gatedPublish.js';

const ERROR_KEYS = Object.freeze({
    FILE_BYTES_AMBIGUOUS: 'gatedPublish.multipartFailure.FILE_BYTES_AMBIGUOUS',
    FILE_RAW_DATA_TOO_LARGE: 'gatedPublish.multipartFailure.FILE_RAW_DATA_TOO_LARGE',
    FILE_SOURCE_AMBIGUOUS: 'gatedPublish.multipartFailure.FILE_SOURCE_AMBIGUOUS',
    FILE_REF_RESOLVER_MISSING: 'gatedPublish.multipartFailure.FILE_REF_RESOLVER_MISSING',
    FILE_REF_MISSING: 'gatedPublish.multipartFailure.FILE_REF_MISSING',
    FILE_MULTIPART_SIZES_INVALID: 'gatedPublish.multipartFailure.FILE_MULTIPART_SIZES_INVALID',
    FILE_UPLOAD_NOT_FOUND: 'gatedPublish.multipartFailure.FILE_UPLOAD_NOT_FOUND',
    FILE_UPLOAD_WALLET_MISMATCH: 'gatedPublish.multipartFailure.FILE_UPLOAD_WALLET_MISMATCH',
    GATE_IV_INVALID: 'gatedPublish.multipartFailure.GATE_IV_INVALID',
    GATED_BYTES_TOO_LARGE: 'gatedPublish.multipartFailure.GATED_BYTES_TOO_LARGE',
    ORIGINAL_BYTES_TOO_LARGE: 'gatedPublish.multipartFailure.ORIGINAL_BYTES_TOO_LARGE',
    TOO_MANY_PARTS: 'gatedPublish.multipartFailure.TOO_MANY_PARTS',
    EMPTY_FILE: 'gatedPublish.multipartFailure.EMPTY_FILE',
    STORED_BYTES_TOO_LARGE: 'gatedPublish.multipartFailure.STORED_BYTES_TOO_LARGE',
    PART_SOURCE_READ_INVALID: 'gatedPublish.multipartFailure.PART_SOURCE_READ_INVALID',
    STREAM_GATED_UNSUPPORTED: 'gatedPublish.multipartFailure.STREAM_GATED_UNSUPPORTED',
    DEFLATE_FAILED: 'gatedPublish.multipartFailure.DEFLATE_FAILED',
    PART_DIGEST_CHANGED: 'gatedPublish.multipartFailure.PART_DIGEST_CHANGED',
});

/** Return safe user copy for a known multipart route or planner error. */
export function multipartUploadErrorMessage(error) {
    if (!error || typeof error !== 'object') return null;
    const code = /** @type {{code?: unknown}} */ (error).code;
    if (typeof code !== 'string') return null;
    const key = ERROR_KEYS[code];
    return key ? t(key) : null;
}
