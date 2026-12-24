// Builds `crates/circles-wasm` into `ui/wasm/` when it is missing or older than its sources.
//
//   circles.wasm       for use
//   circles-mock.wasm  with a stand-in for the server too, for the mock mode and the tests
//
// `vite.config.ts` calls it, so every script of the page has it. It needs cargo and the target
// `wasm32-unknown-unknown`, which `rust-toolchain.toml` names.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, renameSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const OUT = join(ROOT, "ui/wasm");
const SOURCES = [
  "Cargo.toml",
  "Cargo.lock",
  "rust-toolchain.toml",
  ".cargo/config.toml",
  ...["circles-core", "circles-ops", "circles-wasm"].flatMap((name) => [
    `crates/${name}/Cargo.toml`,
    `crates/${name}/src`,
  ]),
];
const TARGET = "wasm32-unknown-unknown";
/** Its own folder: a build here waits for no other one of cargo's. */
const BUILT = join(ROOT, "target/page");
const KINDS = {
  use: { file: "circles.wasm", features: [] },
  mock: { file: "circles-mock.wasm", features: ["--features", "stand-in"] },
};

const changed = (path) => {
  const about = statSync(path);
  if (!about.isDirectory()) return about.mtimeMs;
  return Math.max(...readdirSync(path).map((name) => changed(join(path, name))));
};

/** Makes sure the module is there and is of these sources, and says where it is. */
export function wasm(kind) {
  const { file, features } = KINDS[kind];
  const out = join(OUT, file);
  const built = statSync(out, { throwIfNoEntry: false })?.mtimeMs ?? 0;
  if (built > Math.max(...SOURCES.map((path) => changed(join(ROOT, path))))) return out;

  console.info(`Building ui/wasm/${file} …`);
  const bin = join(process.env.CARGO_HOME ?? join(homedir(), ".cargo"), "bin");
  const args = ["build", "--locked", "--package", "circles-wasm", "--profile", "wasm"];
  const { status, error } = spawnSync(
    "cargo",
    [...args, "--target", TARGET, "--target-dir", BUILT, "--quiet", ...features],
    {
      cwd: ROOT,
      stdio: "inherit",
      // rustup's own directory, for a shell that does not have it.
      env: { ...process.env, PATH: `${process.env.PATH}:${bin}` },
    },
  );
  if (error || status !== 0) {
    throw new Error(`${file} could not be built${error ? `: ${error.message}` : ""}`);
  }
  mkdirSync(OUT, { recursive: true });
  // Put in place in one go: another script may be reading it.
  const whole = join(OUT, `${file}.${process.pid}`);
  copyFileSync(join(BUILT, TARGET, "wasm/circles_wasm.wasm"), whole);
  renameSync(whole, out);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const kind of Object.keys(KINDS)) wasm(kind);
}
