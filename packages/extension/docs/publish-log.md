<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Copyright © 2026 Dankest, LLC -->
<!-- // PartyWallet fork seam: Reset inherited Chrome upload history for the fork. -->

# Chrome Web Store publish log

**Status:** PartyWallet has not been uploaded yet.
**Canonical item name:** `io.partywallet.app.extension`.
**Store-assigned extension IDs:** none.

## Purpose and rule of use

Every time the release operator uploads a PartyWallet build to the Chrome Web Store console, they append one row to this file in the same step as the upload. Nothing secret goes in this file: no OAuth tokens, console passwords, or recovery codes.

The store-version monitor reads this table and treats a live version without a matching row as an incident signal. Compare the store against this upload record, not against a release tag that may be ahead during review.

## Columns

| version | zip sha256 | item (main/beta) | operator | date |
|---|---|---|---|---|

- **version:** the `version` string from the uploaded `manifest.json`.
- **zip sha256:** sha256 of the exact zip uploaded.
- **item:** the Chrome Web Store item, such as `main` or `beta`.
- **operator:** the named release operator.
- **date:** the date the upload was submitted through the console.

## Log

| version | zip sha256 | item | operator | date |
|---|---|---|---|---|
