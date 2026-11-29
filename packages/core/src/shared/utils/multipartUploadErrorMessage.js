// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { t } from '../../i18n/index.js';
import '../../i18n/locales/en/gatedPublish.js';

// One literal key per code, so the translation coverage checks can see every
// key this helper reads.
function messageForCode(code) {
    switch (code) {
        case 'FILE_BYTES_AMBIGUOUS': return t('gatedPublish.multipartFailure.fileBytesAmbiguous');
        case 'FILE_RAW_DATA_TOO_LARGE': return t('gatedPublish.multipartFailure.fileRawDataTooLarge');
        case 'FILE_SOURCE_AMBIGUOUS': return t('gatedPublish.multipartFailure.fileSourceAmbiguous');
        case 'FILE_REF_RESOLVER_MISSING': return t('gatedPublish.multipartFailure.fileRefResolverMissing');
        case 'FILE_REF_MISSING': return t('gatedPublish.multipartFailure.fileRefMissing');
        case 'FILE_MULTIPART_SIZES_INVALID': return t('gatedPublish.multipartFailure.fileMultipartSizesInvalid');
        case 'FILE_UPLOAD_NOT_FOUND': return t('gatedPublish.multipartFailure.fileUploadNotFound');
        case 'FILE_UPLOAD_WALLET_MISMATCH': return t('gatedPublish.multipartFailure.fileUploadWalletMismatch');
        case 'GATE_IV_INVALID': return t('gatedPublish.multipartFailure.gateIvInvalid');
        case 'GATED_BYTES_TOO_LARGE': return t('gatedPublish.multipartFailure.gatedBytesTooLarge');
        case 'ORIGINAL_BYTES_TOO_LARGE': return t('gatedPublish.multipartFailure.originalBytesTooLarge');
        case 'TOO_MANY_PARTS': return t('gatedPublish.multipartFailure.tooManyParts');
        case 'EMPTY_FILE': return t('gatedPublish.multipartFailure.emptyFile');
        case 'STORED_BYTES_TOO_LARGE': return t('gatedPublish.multipartFailure.storedBytesTooLarge');
        case 'PART_SOURCE_READ_INVALID': return t('gatedPublish.multipartFailure.partSourceReadInvalid');
        case 'STREAM_GATED_UNSUPPORTED': return t('gatedPublish.multipartFailure.streamGatedUnsupported');
        case 'DEFLATE_FAILED': return t('gatedPublish.multipartFailure.deflateFailed');
        case 'PART_DIGEST_CHANGED': return t('gatedPublish.multipartFailure.partDigestChanged');
        default: return null;
    }
}

/** Return safe user copy for a known multipart route or planner error. */
export function multipartUploadErrorMessage(error) {
    if (!error || typeof error !== 'object') return null;
    const code = /** @type {{code?: unknown}} */ (error).code;
    if (typeof code !== 'string') return null;
    return messageForCode(code);
}
