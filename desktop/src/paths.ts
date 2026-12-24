/** Where the address book, the `circles` binary and the page are. */
import { existsSync } from "node:fs";
import { isAbsolute, join } from "node:path";

type Env = Readonly<Record<string, string | undefined>>;

/** The data directory, by the rule of `circles serve`. */
export function dataDir(env: Env): string {
  if (env.CIRCLES_DATA_DIR) return env.CIRCLES_DATA_DIR;
  if (env.XDG_DATA_HOME && isAbsolute(env.XDG_DATA_HOME)) return join(env.XDG_DATA_HOME, "circles");
  if (env.HOME) return join(env.HOME, ".local/share/circles");
  throw new Error("Set CIRCLES_DATA_DIR or HOME: there is nowhere to keep the address book.");
}

export interface Install {
  readonly packaged: boolean;
  /** Electron's `process.resourcesPath`. */
  readonly resources: string;
  /** `desktop/` in a checkout. */
  readonly app: string;
}

export function serverBinary(env: Env, install: Install, exists = existsSync): string {
  if (install.packaged) return join(install.resources, "bin/circles");
  if (env.CIRCLES_BINARY) return env.CIRCLES_BINARY;
  const release = join(install.app, "../target/release/circles");
  return exists(release) ? release : join(install.app, "../target/debug/circles");
}

export function pageDir(env: Env, install: Install): string {
  if (install.packaged) return join(install.resources, "ui");
  return env.CIRCLES_UI || join(install.app, "../ui/dist");
}

export function windowIcon(install: Install): string {
  return install.packaged
    ? join(install.resources, "icon.png")
    : join(install.app, "build/icons/512x512.png");
}
