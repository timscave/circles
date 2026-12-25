/**
 * What gives the simulation its pace: in a worker, or in the page where no worker can be made. It works
 * with the clock, the timer and the way to post that it is handed, so its tests have a clock of their own.
 *
 * It ticks by the clock and not by the frame: 240 ticks in a second, 120 while a mark is held, in
 * chunks of at most `CHUNK_MS` with a pause between them in which it hears what it is told. One that is
 * settled `unseen` has no clock to follow and runs as fast as it can. When it is more than `BEHIND`
 * ticks behind, on a slow machine, it lets them go.
 *
 * It stops by itself: at rest, and on `pause`, when the window is hidden. Then it has no timer and says
 * nothing until it is told something.
 *
 * The places go back and forth in two buffers. The page hands one over with `frame`, and the host fills
 * it after its next chunk and hands it back. The page draws the one while the other is away.
 */
import type { Sim, SimGraph } from "./sim";

/** The ticks in a second, while it settles and while a mark is held. */
export const RATE = 240;
export const RATE_HELD = 120;
/** The longest it ticks before it hears what it is told, in ms. */
const CHUNK_MS = 8;
/** How many ticks it may be behind the clock. */
const BEHIND = 64;

/** What the page tells it. `gen` is the number of a web: a frame for another one is not filled. */
export type HostIn =
  | ({ t: "init"; gen: number; unseen: boolean } & SimGraph)
  | { t: "pin"; i: number; x: number; y: number }
  | { t: "drop" }
  | { t: "pause" }
  | { t: "resume" }
  | { t: "frame"; gen: number; buf: ArrayBuffer };

/** What it tells the page. */
export type HostOut =
  | {
      t: "frame";
      gen: number;
      buf: ArrayBuffer;
      /** Whether `buf` has the places: not for another `gen`, nor when it is too short. */
      filled: boolean;
      alpha: number;
      live: boolean;
      held: boolean;
    }
  /** It has stopped, at rest or paused, and no frame was asked for. */
  | { t: "rest"; gen: number };

export interface HostEnv {
  createSim: (graph: SimGraph) => Sim;
  /** Milliseconds, from any origin. */
  now: () => number;
  /** Runs `fn` once after `ms`. With 0, as soon as what waits has been heard. */
  schedule: (fn: () => void, ms: number) => void;
  post: (msg: HostOut, transfer: ArrayBuffer[]) => void;
}

/** It is handed every message of the page. */
export function createHost(env: HostEnv): (msg: HostIn) => void {
  let sim: Sim | null = null;
  let gen = 0;
  let running = false;
  let paused = false;
  let unseen = false;
  /** The buffer that waits for the end of a chunk. */
  let want: ArrayBuffer | null = null;
  let wantGen = 0;
  /** `done` ticks since `since`, at `rate` in a second. */
  let since = 0;
  let done = 0;
  let rate = RATE;

  const REST = { alpha: 0, live: false, held: false };
  const state = ({ alpha, live, held }: Sim) => ({ alpha, live, held });

  const handBack = (buf: ArrayBuffer, of: number): void => {
    const filled = sim !== null && of === gen && buf.byteLength >= sim.n * 8;
    if (sim && filled) sim.read(new Float32Array(buf, 0, sim.n * 2));
    env.post({ t: "frame", gen: of, buf, filled, ...(sim ? state(sim) : REST) }, [buf]);
  };

  const answer = (): boolean => {
    if (!want) return false;
    const buf = want;
    want = null;
    handBack(buf, wantGen);
    return true;
  };

  const restart = (): void => {
    since = env.now();
    done = 0;
  };

  const run = (): void => {
    if (!sim || paused || !sim.live) {
      running = false;
      if (!answer()) env.post({ t: "rest", gen }, []);
      return;
    }
    const r = sim.held ? RATE_HELD : RATE;
    if (r !== rate) {
      rate = r;
      restart();
    }
    const due =
      unseen && !sim.held ? BEHIND : Math.floor(((env.now() - since) * rate) / 1000) - done;
    if (due <= 0) {
      /* Early: until the next tick is due. */
      const at = ((done + 1) * 1000) / rate - (env.now() - since);
      env.schedule(run, Math.max(1, Math.ceil(at)));
      return;
    }
    const most = Math.min(due, BEHIND);
    const t0 = env.now();
    let did = 0;
    while (did < most && sim.live) {
      sim.step(1);
      did++;
      if (env.now() - t0 >= CHUNK_MS) break;
    }
    done += did;
    if (due > BEHIND) restart();
    answer();
    env.schedule(run, 0);
  };

  const kick = (): void => {
    if (running || paused || !sim || !sim.live) return;
    running = true;
    rate = sim.held ? RATE_HELD : RATE;
    restart();
    env.schedule(run, 0);
  };

  return (msg) => {
    switch (msg.t) {
      case "init": {
        /* What was asked of the web before goes back now, with its places. */
        answer();
        gen = msg.gen;
        unseen = msg.unseen;
        sim = env.createSim(msg);
        restart();
        kick();
        return;
      }
      case "pin":
        sim?.pin(msg.i, msg.x, msg.y);
        kick();
        return;
      case "drop":
        sim?.drop();
        kick();
        return;
      case "pause":
        paused = true;
        return;
      case "resume":
        paused = false;
        if (running) restart();
        else kick();
        return;
      case "frame":
        /* One waits at a time: an earlier one is answered now. */
        answer();
        want = msg.buf;
        wantGen = msg.gen;
        if (!running) answer();
        return;
    }
  };
}
