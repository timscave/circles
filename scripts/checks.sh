#!/usr/bin/env bash
# The fast tier: what CI runs as `CI passed` and what the pre-push hook runs.
set -euo pipefail

cd "$(dirname "$0")/.."

# rustup's own directory first: a shim of another tool manager may not know the pinned toolchain.
if [ -x "${CARGO_HOME:-$HOME/.cargo}/bin/rustup" ]; then
  PATH="${CARGO_HOME:-$HOME/.cargo}/bin:$PATH"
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

printf '\nAll checks passed.\n'
