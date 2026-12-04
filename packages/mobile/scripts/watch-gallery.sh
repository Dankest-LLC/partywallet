#!/usr/bin/env bash
# Copyright © 2025-2026 Dankest, LLC
# SPDX-License-Identifier: AGPL-3.0-or-later

set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
gallery_dir="${WATCH_GALLERY_DIR:-$root/tmp/watch-gallery}"
export PATH="/Users/jdog/.nvm/versions/node/v22.23.4/bin:$PATH"

mkdir -p "$gallery_dir"
gallery_dir="$(cd "$gallery_dir" && pwd)"

for destination in watch49 watch41; do
    TEST_RUNNER_WATCH_GALLERY_DIR="$gallery_dir" \
        bash "$root/packages/mobile/scripts/watch-test.sh" \
        "$destination" WatchScreenGalleryTests/testWritesGallery
done

echo "watch-gallery: files written to $gallery_dir"
for file in "$gallery_dir"/*.png; do
    [ -e "$file" ] || continue
    echo "$file"
done
