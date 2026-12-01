#!/usr/bin/env bash
# Copyright (C) 2026 Dankest, LLC
# SPDX-License-Identifier: AGPL-3.0-or-later
# PartyWallet fork layer (not part of upstream xchain-wallet).
#
# Deploy one commit of the PartyWallet web build to https://preview.partywallet.io.
# Builds in its own worktree with a frozen-lockfile install, so the main checkout's
# uncommitted edits and relinked node_modules never reach the preview.
#
# Usage: tools/party/deploy-preview.sh <commit>
set -euo pipefail

REPO="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
COMMIT="$(git -C "$REPO" rev-parse --short "${1:?usage: deploy-preview.sh <commit>}")"
WORKTREE="$REPO/tmp/lanes/deploy"
HOST="services01.coindaddy.io"
SITE="/var/www/virtual/preview.partywallet.io"
ARCHIVE="$REPO/tmp/pw-preview-$COMMIT.tgz"

if [[ ! -d "$WORKTREE" ]]; then
    git -C "$REPO" worktree add -q --detach "$WORKTREE" "$COMMIT"
fi
git -C "$WORKTREE" checkout -q --detach "$COMMIT"
pnpm --dir "$WORKTREE" install --frozen-lockfile --prefer-offline > "$REPO/tmp/deploy-preview-install.log" 2>&1
pnpm --config.verify-deps-before-run=false --dir "$WORKTREE/packages/web" run build > "$REPO/tmp/deploy-preview-build.log" 2>&1
test -f "$WORKTREE/packages/web/dist/index.html"

tar -C "$WORKTREE/packages/web/dist" -czf "$ARCHIVE" .
ssh -o BatchMode=yes "$HOST" 'mkdir -p /tmp/pw-preview-upload'
scp -q "$ARCHIVE" "$HOST:/tmp/pw-preview-upload/"
ssh -o BatchMode=yes "$HOST" "set -e
R=$SITE/releases/fork-$COMMIT
sudo -n mkdir -p \$R
sudo -n tar -xzf /tmp/pw-preview-upload/pw-preview-$COMMIT.tgz -C \$R
sudo -n chown -R www:www \$R
test -f \$R/index.html
sudo -n ln -sfn \$R $SITE/current
readlink $SITE/current"

echo "Deployed $COMMIT to https://preview.partywallet.io"
echo "Next: run test/e2e/tests/party/live-balances.spec.js and onboarding.spec.js against it."
