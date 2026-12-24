import type { Problem, WriteResult } from "../api/generated";
import { type Answer, Rules } from "../store/rules";
import type { Input, Outcome, WriteName } from "../store/server";

export interface Start {
  /** The moment of its clock: `2026-12-22T14:30`. */
  readonly now: string;
  /** A generated address book. Without one it is empty. */
  readonly sample?: "small" | "large";
  /** Whether its clock stands still, and with it the page's. */
  readonly fixed?: boolean;
}

/** A write as it is made on the server, by an agent when it has a number. */
export interface Written {
  readonly name: WriteName;
  readonly input: Input;
  readonly agent?: number | undefined;
}

/**
 * A server in memory: the real rules on an address book of its own. See `stand_in.rs` of
 * `crates/circles-wasm`.
 */
export class StandIn {
  readonly #rules: Rules;

  private constructor(rules: Rules, start: Start) {
    this.#rules = rules;
    this.#must({ open: start });
  }

  static async start(module: WebAssembly.Module, start: Start): Promise<StandIn> {
    return new StandIn(await Rules.start(module), start);
  }

  #must<T>(stand_in: object | string): T {
    return this.#rules.must<T>({ stand_in });
  }

  setNow(now: string) {
    this.#must({ now: { now } });
  }

  /** `GET /v1/snapshot`, as it is written. */
  snapshot(): Uint8Array {
    const answer = this.#rules.bytes([new TextEncoder().encode('{"stand_in":"snapshot"}')]);
    return answer.slice('{"data":'.length, -"}".length);
  }

  /** The changes the stream has after an `at`. */
  missed(after: string): readonly { readonly at: string }[] {
    return this.#must({ missed: { after } });
  }

  write({ name, input, agent }: Written): Outcome {
    const answer: Answer<WriteResult> = this.#rules.ask({
      stand_in: { write: { call: { name, input }, agent } },
    });
    const { data: result, problem } = answer;
    return problem ? { problem: problem as Problem } : { result };
  }

  /** For a write that is known to be right. */
  mustWrite(written: Written): WriteResult {
    const { result, problem } = this.write(written);
    if (problem) throw new Error(`${written.name}: ${problem.message}`);
    return result;
  }
}
