import type { WriteResult } from "../api/generated";
import type { Follower, Input, Outcome, Server, WriteName } from "../store/server";
import type { StandIn, Written } from "./StandIn";

/** In place of `circles serve`: it answers at once, and keeps nothing. */
export class MockServer implements Server {
  readonly #standIn: StandIn;
  readonly #clock: (() => string) | undefined;
  readonly #followers = new Set<{ at: string; readonly follower: Follower }>();

  /** Without a clock, its time stands still. */
  constructor(standIn: StandIn, clock?: () => string) {
    this.#standIn = standIn;
    this.#clock = clock;
  }

  readonly snapshot = async (): Promise<Uint8Array> => this.#standIn.snapshot();

  readonly follow = (at: string, follower: Follower): (() => void) => {
    const one = { at, follower };
    this.#followers.add(one);
    queueMicrotask(() => {
      if (!this.#followers.has(one)) return;
      follower.connected(true);
      this.#publish();
    });
    return () => this.#followers.delete(one);
  };

  readonly write = async (name: WriteName, input: Input): Promise<Outcome> => {
    if (this.#clock) this.#standIn.setNow(this.#clock());
    const outcome = this.#standIn.write({ name, input });
    queueMicrotask(() => this.#publish());
    return outcome;
  };

  /** What an agent or another window writes: it comes to the page through the stream. */
  elsewhere(written: Written): WriteResult {
    const result = this.#standIn.mustWrite(written);
    this.#publish();
    return result;
  }

  #publish() {
    for (const one of this.#followers) {
      for (const change of this.#standIn.missed(one.at)) {
        one.at = change.at;
        one.follower.change(JSON.stringify(change));
      }
    }
  }
}
