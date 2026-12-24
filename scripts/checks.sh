#!/usr/bin/env bash
# The fast tier: what CI runs as `CI passed` and what the pre-push hook runs.
#
#   checks.sh          runs everything
#   checks.sh --once   the hook's: nothing to do when these very files passed before
set -euo pipefail

cd "$(dirname "$0")/.."

# rustup's own directory first: a shim of another tool manager may not know the pinned toolchain.
if [ -x "${CARGO_HOME:-$HOME/.cargo}/bin/rustup" ]; then
  PATH="${CARGO_HOME:-$HOME/.cargo}/bin:$PATH"
fi

# The files as they are committed. Nothing while some are not.
tree() {
  [ -z "$(git status --porcelain 2>/dev/null)" ] && git rev-parse 'HEAD^{tree}' 2>/dev/null
}
# One tree to a line, shared by every worktree of the clone.
passed="$(git rev-parse --git-common-dir 2>/dev/null)/circles-passed"
before="$(tree || true)"
if [ "${1:-}" = "--once" ] && [ -n "$before" ] && grep -qsxF "$before" "$passed"; then
  echo "These files passed the checks before."
  exit 0
fi

step() {
  printf '\n==> %s\n' "$*"
  "$@"
}

rust() {
  step cargo fmt --all --check
  step cargo clippy --workspace --all-targets --all-features --locked -- -D warnings
  step cargo test --workspace --locked
}

# The page or the shell.
package() {
  [ -f "$1/package.json" ] || return 0 # not there yet
  cd "$1"
  [ -d node_modules ] || step npm ci
  step npm run lint
  step npm run typecheck
  step npm run test
  step npm run build --if-present
}

if [ -n "${CIRCLES_REQUIRE_TIME_BUDGETS:-}" ]; then
  # The strict time budgets are for CI, and anyone who asks. One thing at a time: what runs beside a
  # measurement slows it.
  rust
  if compgen -G "crates/*/tests/timing.rs" >/dev/null; then
    step cargo test --workspace --locked --release --test timing -- --nocapture --test-threads 1
  fi
  (package ui)
  (package desktop)
else
  logs=$(mktemp -d)
  trap 'rm -rf "$logs"' EXIT
  parts=("rust" "package ui" "package desktop")
  pids=()
  for at in "${!parts[@]}"; do
    # The words of a part are a function and its argument.
    # shellcheck disable=SC2086
    (${parts[$at]}) >"$logs/$at" 2>&1 &
    pids+=($!)
  done
  failed=()
  for at in "${!parts[@]}"; do
    wait "${pids[$at]}" || failed+=("${parts[$at]}")
    cat "$logs/$at"
  done
  if [ ${#failed[@]} -gt 0 ]; then
    printf '\nFailed: %s\n' "${failed[*]}"
    exit 1
  fi
fi

if [ -n "$before" ] && [ "$before" = "$(tree || true)" ]; then
  echo "$before" >>"$passed"
fi
printf '\nAll checks passed.\n'
