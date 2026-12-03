#!/usr/bin/env bash
# Copyright (C) 2026 Dankest, LLC
# SPDX-License-Identifier: AGPL-3.0-or-later
# PartyWallet fork layer (not part of upstream xchain-wallet).
#
# Build the PartyWallet web release with the Node version pinned by its tag.
#
# Usage: tools/party/build-release-web.sh --tag vX.Y.Z --out <dir> [--sign] [--node-dir <bin dir>] [--allow-unsigned]
# --sign signs the manifest from the tag worktree (sign.sh needs a checkout at the tag).
set -euo pipefail

fail() {
    echo "build-release-web.sh: $1" >&2
    exit 2
}

TAG=""
OUT_ARG=""
NODE_DIR_ARG=""
ALLOW_UNSIGNED=0
SIGN=0
RELEASE_KEY="${XCHAIN_RELEASE_GPG_KEY:-E408475F63159FF61EA06A74FA47076E2723B47B}"
PASSPHRASE_FILE="${PARTYWALLET_RELEASE_PASSPHRASE_FILE:-$HOME/.partywallet-release/release-key.passphrase}"

while [[ $# -gt 0 ]]; do
    case "$1" in
        --tag)
            [[ $# -ge 2 ]] || fail "--tag needs a value"
            TAG="$2"
            shift 2
            ;;
        --out)
            [[ $# -ge 2 ]] || fail "--out needs a value"
            OUT_ARG="$2"
            shift 2
            ;;
        --node-dir)
            [[ $# -ge 2 ]] || fail "--node-dir needs a value"
            NODE_DIR_ARG="$2"
            shift 2
            ;;
        --sign)
            SIGN=1
            shift
            ;;
        --allow-unsigned)
            ALLOW_UNSIGNED=1
            shift
            ;;
        -h|--help)
            echo "Usage: tools/party/build-release-web.sh --tag vX.Y.Z --out <dir> [--sign] [--node-dir <bin dir>] [--allow-unsigned]"
            exit 0
            ;;
        *)
            fail "unknown argument: $1"
            ;;
    esac
done

[[ -n "$TAG" ]] || fail "--tag is required"
[[ -n "$OUT_ARG" ]] || fail "--out is required"
[[ "$TAG" =~ ^v[0-9]+\.[0-9]+\.[0-9]+([.-][0-9A-Za-z.-]+)?$ ]] \
    || fail "tag must have the form vX.Y.Z"

SCRIPT_PATH="${BASH_SOURCE[0]}"
if [[ "$SCRIPT_PATH" != /* ]]; then
    SCRIPT_PATH="$PWD/$SCRIPT_PATH"
fi
SCRIPT_DIR="${SCRIPT_PATH%/*}"
REPO="$(git -C "$SCRIPT_DIR" rev-parse --show-toplevel)"

if [[ "$OUT_ARG" == /* ]]; then
    OUT_DIR="$OUT_ARG"
else
    OUT_DIR="$PWD/$OUT_ARG"
fi

if ! TOOLCHAIN_JSON="$(git -C "$REPO" show "${TAG}:tools/release/toolchain.json" 2>/dev/null)"; then
    fail "cannot read tools/release/toolchain.json at $TAG"
fi
if ! PINNED_NODE_VERSION="$(printf '%s' "$TOOLCHAIN_JSON" | node -e '
const fs = require("node:fs");
const value = JSON.parse(fs.readFileSync(0, "utf8")).node?.version;
if (typeof value !== "string" || value.length === 0) process.exit(1);
process.stdout.write(value);
')"; then
    fail "cannot parse node.version from tools/release/toolchain.json at $TAG"
fi

case "$(uname -s)" in
    Darwin) NODE_OS="darwin" ;;
    Linux) NODE_OS="linux" ;;
    *) fail "unsupported Node host: $(uname -s)" ;;
esac
case "$(uname -m)" in
    arm64|aarch64) NODE_ARCH="arm64" ;;
    x86_64|amd64) NODE_ARCH="x64" ;;
    *) fail "unsupported Node architecture: $(uname -m)" ;;
esac

DEFAULT_NODE_DIR="$HOME/.partywallet-release/toolchain/node-v${PINNED_NODE_VERSION}-${NODE_OS}-${NODE_ARCH}/bin"
NODE_DIR="${NODE_DIR_ARG:-${PARTYWALLET_NODE_DIR:-$DEFAULT_NODE_DIR}}"
if [[ "$NODE_DIR" != /* ]]; then
    NODE_DIR="$PWD/$NODE_DIR"
fi
EXPECTED_NODE="$NODE_DIR/node"
[[ -x "$EXPECTED_NODE" ]] \
    || fail "expected Node v$PINNED_NODE_VERSION at $EXPECTED_NODE"
ACTUAL_NODE_VERSION="$("$EXPECTED_NODE" -v 2>/dev/null || true)"
[[ "$ACTUAL_NODE_VERSION" == "v$PINNED_NODE_VERSION" ]] \
    || fail "expected Node v$PINNED_NODE_VERSION at $EXPECTED_NODE, found ${ACTUAL_NODE_VERSION:-no version}"

if [[ "$ALLOW_UNSIGNED" -ne 1 ]]; then
    git -C "$REPO" verify-tag "$TAG" >/dev/null 2>&1 \
        || fail "tag $TAG is not a signed tag that verifies"
fi

WORKTREE="$REPO/tmp/lanes/release-$TAG"
WORKTREE_ADDED=0
cleanup() {
    local status=$?
    trap - EXIT
    if [[ "$WORKTREE_ADDED" -eq 1 ]]; then
        if ! git -C "$REPO" worktree remove --force "$WORKTREE"; then
            echo "build-release-web.sh: failed to remove worktree $WORKTREE" >&2
            if [[ "$status" -eq 0 ]]; then
                status=1
            fi
        fi
    fi
    exit "$status"
}
trap cleanup EXIT

[[ ! -e "$WORKTREE" ]] || fail "worktree path already exists: $WORKTREE"
mkdir -p "$OUT_DIR"
git -C "$REPO" worktree add --detach "$WORKTREE" "$TAG"
WORKTREE_ADDED=1

PATH="$NODE_DIR:$PATH" pnpm --dir "$WORKTREE" install --frozen-lockfile
PATH="$NODE_DIR:$PATH" pnpm --dir "$WORKTREE/packages/web" run build

EXPECTED_WALLET_VERSION="${TAG#v}"
BUILD_INFO="$WORKTREE/packages/core/src/buildInfo.js"
ACTUAL_WALLET_VERSION="$("$EXPECTED_NODE" -e '
const fs = require("node:fs");
const source = fs.readFileSync(process.argv[1], "utf8");
const match = source.match(/export const WALLET_VERSION = '\''([^'\'']+)'\''/);
if (!match) process.exit(1);
process.stdout.write(match[1]);
' "$BUILD_INFO")" || fail "cannot read WALLET_VERSION from $BUILD_INFO"
[[ "$ACTUAL_WALLET_VERSION" == "$EXPECTED_WALLET_VERSION" ]] \
    || fail "WALLET_VERSION is $ACTUAL_WALLET_VERSION, expected $EXPECTED_WALLET_VERSION for $TAG"

DIST_DIR="$WORKTREE/packages/web/dist"
INDEX_HTML="$DIST_DIR/index.html"
[[ -f "$INDEX_HTML" ]] || fail "web build did not create $INDEX_HTML"
INITIAL_ENTRY_REL="$("$EXPECTED_NODE" -e '
const fs = require("node:fs");
const html = fs.readFileSync(process.argv[1], "utf8");
const match = html.match(/<script\b[^>]*\bsrc=["'\''](?:\.\/?|\/)?(assets\/index-[^"'\''?]+\.js)(?:\?[^"'\'']*)?["'\'']/i);
if (!match) process.exit(1);
process.stdout.write(match[1]);
' "$INDEX_HTML")" || fail "cannot find an assets/index-*.js script in $INDEX_HTML"
INITIAL_ENTRY="$DIST_DIR/$INITIAL_ENTRY_REL"
[[ -f "$INITIAL_ENTRY" ]] || fail "initial entry does not exist: $INITIAL_ENTRY"
INITIAL_ENTRY_SIZE="$(wc -c < "$INITIAL_ENTRY" | tr -d '[:space:]')"
[[ "$INITIAL_ENTRY_SIZE" =~ ^[0-9]+$ ]] || fail "cannot measure initial entry: $INITIAL_ENTRY"
(( INITIAL_ENTRY_SIZE < 900000 )) \
    || fail "initial entry is $INITIAL_ENTRY_SIZE bytes, limit is 899999: $INITIAL_ENTRY"

TARBALL="$OUT_DIR/xchain-wallet-web-$TAG.tar.gz"
tar -C "$DIST_DIR" -czf "$TARBALL" .
if command -v sha256sum >/dev/null 2>&1; then
    TARBALL_SHA256="$(sha256sum "$TARBALL" | awk '{print $1}')"
else
    TARBALL_SHA256="$(shasum -a 256 "$TARBALL" | awk '{print $1}')"
fi

echo "Tarball: $TARBALL"
echo "SHA-256: $TARBALL_SHA256"
echo "Node: $ACTUAL_NODE_VERSION ($EXPECTED_NODE)"
echo "Initial entry: $INITIAL_ENTRY_REL ($INITIAL_ENTRY_SIZE bytes)"
if [[ "$SIGN" -eq 1 ]]; then
    [[ -f "$PASSPHRASE_FILE" ]] || fail "passphrase file not found: $PASSPHRASE_FILE"
    XCHAIN_RELEASE_GPG_KEY="$RELEASE_KEY" PATH="$NODE_DIR:$PATH" bash "$WORKTREE/tools/release/sign.sh" \
        --tag "$TAG" --input "$OUT_DIR" --repo "$WORKTREE" --lane web \
        --passphrase-file "$PASSPHRASE_FILE" --unattended
    echo "Signed: $OUT_DIR/RELEASE_HASHES.txt (+ .asc) with $RELEASE_KEY"
else
    echo "Next: rerun with --sign to sign the manifest from the tag worktree"
fi
