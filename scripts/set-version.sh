#!/usr/bin/env bash
# Writes a version everywhere it is written.
#
#   set-version.sh X.Y.Z
set -euo pipefail

cd "$(dirname "$0")/.."
version="${1:-}"
number='(0|[1-9][0-9]*)'
[[ "$version" =~ ^$number\.$number\.$number$ ]] || {
  echo "usage: scripts/set-version.sh X.Y.Z" >&2
  exit 2
}
sed -i "/^\[workspace.package\]/,/^\[/ s/^version = .*/version = \"$version\"/" Cargo.toml
sed -i "/^name = \"circles/ { n; s/^version = .*/version = \"$version\"/ }" Cargo.lock
sed -i "s/^    \"version\": \"[^\"]*\"\$/    \"version\": \"$version\"/" docs/openapi.json
for package in ui desktop; do
  (cd "$package" && npm version "$version" --no-git-tag-version --allow-same-version >/dev/null)
done
