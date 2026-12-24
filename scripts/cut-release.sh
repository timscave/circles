#!/usr/bin/env bash
# Cuts a release, one step at a time, with `gh` signed in (docs/RELEASING.md). It runs on a person's
# computer: a pull request that a workflow opens with its own token does not start the checks.
#
#   cut-release.sh X.Y.Z prepare   the version, in a pull request into develop
#   cut-release.sh X.Y.Z branch    release/X.Y.Z from develop, and its pull request into main
#   cut-release.sh X.Y.Z tag       vX.Y.Z on it, once it is in main
set -euo pipefail

die() {
  echo "cut-release: $*" >&2
  exit 1
}

# What is on origin, whatever this checkout is on.
version_of() { git show "$1:Cargo.toml" | sed -n 's/^version = "\(.*\)"$/\1/p' | head -1; }
has_notes() { git show "$1:CHANGELOG.md" | grep -qxF "## $version"; }

prepare() {
  has_notes origin/develop || die "CHANGELOG.md on develop has no section \"## $version\": write it first"
  [ "$(version_of origin/develop)" != "$version" ] || die "develop is $version already: go on with branch"
  git switch --quiet --create "chore/release-$version" --no-track origin/develop
  scripts/set-version.sh "$version"
  git commit --quiet --all --message "$title"
  git push --quiet --set-upstream origin "chore/release-$version"
  gh pr create --base develop --head "chore/release-$version" --title "$title" \
    --body "The version of the release. The steps are in docs/RELEASING.md."
}

branch() {
  [ "$(version_of origin/develop)" = "$version" ] || die "develop is not $version yet: prepare comes first"
  has_notes origin/develop || die "CHANGELOG.md on develop has no section \"## $version\""
  # What is tagged has to be what main holds.
  [ "$(git merge-tree --write-tree origin/main origin/develop)" = "$(git rev-parse 'origin/develop^{tree}')" ] ||
    die "main has something that develop does not"
  git push --quiet origin "origin/develop:refs/heads/release/$version"
  gh pr create --base main --head "release/$version" --title "$title" \
    --body "The release. It goes in with a merge commit. The steps are in docs/RELEASING.md."
}

tag() {
  git merge-base --is-ancestor "origin/release/$version" origin/main ||
    die "release/$version is not in main yet, or not with a merge commit"
  git tag --annotate "v$version" --message "Circles $version" "origin/release/$version"
  git push --quiet origin "refs/tags/v$version"
}

version="${1:-}"
title="chore(release): $version"
case "${2:-}" in
  prepare | branch | tag) ;;
  *) die "usage: cut-release.sh X.Y.Z prepare|branch|tag" ;;
esac
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "'$version' is not a version like 1.2.3"

cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain)" ] || die "there are changes that are not committed"
git fetch --quiet --tags --prune origin
[ -z "$(git tag --list "v$version")" ] || die "v$version is there already"
# On one line: a step changes the files of the checkout, and this one with them.
"$2"; exit
