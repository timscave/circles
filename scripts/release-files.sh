#!/usr/bin/env bash
# What a GitHub release holds beside the two packages: their sums, and the notes, which are the
# section of the version in CHANGELOG.md.
#
#   release-files.sh X.Y.Z <folder with the packages>    writes SHA256SUMS and notes.md in it
set -euo pipefail

version="$1"
changelog="$(cd "$(dirname "$0")/.." && pwd)/CHANGELOG.md"
cd "$2"

# Neither may be missing, or of another version.
sha256sum "Circles-$version-x86_64.AppImage" "Circles-$version-amd64.deb" >SHA256SUMS
awk -v title="## $version" '$0 == title { on = 1; next } /^## / { on = 0 } on' "$changelog" >notes.md
grep -q '[^[:space:]]' notes.md || {
  echo "CHANGELOG.md says nothing of $version" >&2
  exit 1
}
