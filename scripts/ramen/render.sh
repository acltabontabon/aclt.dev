#!/usr/bin/env bash
# Renders every bowl /noodles shows (scripts/ramen/ramen.py) and writes them
# as transparent WebP to public/images/noodles/. Manual: the output is committed.
# Needs Blender 4.2+ (Cycles; uses the GPU where there is one) and cwebp.
#
#   scripts/ramen/render.sh            # everything (a few minutes on a GPU)
#   scripts/ramen/render.sh tonkotsu   # one broth
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/public/images/noodles"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

BROTHS=("${@:-tonkotsu}")
for broth in ${BROTHS[@]}; do
  # resting, and a mouthful up on the chopsticks: all the toy needs
  for state in full lifted; do
    png="$TMP/$broth-$state.png"
    blender -b --factory-startup --python "$ROOT/scripts/ramen/ramen.py" -- \
      --state "$state" --broth "$broth" --out "$png" --width 1600 --height 1200 --samples 256 >/dev/null
    # 1280 wide is plenty for a bowl shown at most ~44rem across, at 2x
    cwebp -quiet -q 84 -alpha_q 90 -m 6 -resize 1280 0 "$png" -o "$OUT/$broth-$state.webp"
    echo "$broth-$state: $(du -h "$OUT/$broth-$state.webp" | cut -f1)"
  done
done
