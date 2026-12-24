#!/usr/bin/env bash
# Draws build/icon.svg, the mark on ink, in every size Linux desktops use. The PNGs are committed.
# Needs rsvg-convert (librsvg).
set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p build/icons
for size in 16 32 48 64 128 256 512; do
  rsvg-convert --width "$size" --height "$size" --output "build/icons/${size}x${size}.png" build/icon.svg
done
