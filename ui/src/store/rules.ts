import type { Problem } from "../api/generated";
import { send } from "./server";

/** What there is to say, or why there is nothing. */
export type Answer<T> =
  | { readonly data: T; readonly problem?: undefined }
  | { readonly problem: Problem; readonly data?: undefined };

/** Where the page stands: what the rules say after everything that may move it. */
export interface Status {
  /** The version the server confirmed. */
  readonly version: number;
  /** Another number each time what is shown may have changed. */
  readonly turn: number;
  /** Where to follow the stream from, as the address book was loaded with. */
  readonly at: string;
  /** The moment of a server whose clock stands still. */
  readonly fixed: string | null;
  /** The moment everything is shown for: `2026-12-22T14:30`. */
  readonly now: string;
  /** The address book has to be loaded again. */
  readonly lost: boolean;
}

interface Exports extends WebAssembly.Exports {
  readonly memory: WebAssembly.Memory;
  readonly circles_input: (length: number) => number;
  readonly circles_call: () => number;
  readonly circles_length: () => number;
}

/** `application/wasm` compiles while it loads. An address without that type loads first. */
export async function compile(address: string): Promise<WebAssembly.Module> {
  const response = await send(address);
  if (!response.ok) throw new Error(`The rules cannot be loaded: ${response.status}`);
  return response.headers.get("content-type") === "application/wasm"
    ? WebAssembly.compileStreaming(response)
    : WebAssembly.compile(await response.arrayBuffer());
}

/** `circles-core` and `circles-ops`, asked in JSON. See `crates/circles-wasm`. */
export class Rules {
  readonly #module: Exports;
  readonly #encoder = new TextEncoder();
  readonly #decoder = new TextDecoder();

  private constructor(instance: WebAssembly.Instance) {
    this.#module = instance.exports as Exports;
  }

  static async start(module: WebAssembly.Module): Promise<Rules> {
    return new Rules(await WebAssembly.instantiate(module, {}));
  }

  /** The answer as it came: where it is stays the module's until the next question. */
  bytes(question: readonly Uint8Array[]): Uint8Array {
    const { memory, circles_input, circles_call, circles_length } = this.#module;
    let at = circles_input(question.reduce((length, part) => length + part.length, 0));
    for (const part of question) {
      new Uint8Array(memory.buffer, at, part.length).set(part);
      at += part.length;
    }
    const answer = circles_call();
    return new Uint8Array(memory.buffer, answer, circles_length());
  }

  /** The answer as it is written, which tells an unchanged one without reading it. */
  text(question: string): string {
    return this.#decoder.decode(this.bytes([this.#encoder.encode(question)]));
  }

  ask<T>(question: string | object): Answer<T> {
    return JSON.parse(
      this.text(typeof question === "string" ? question : JSON.stringify(question)),
    );
  }

  /** For a question that has an answer whatever a person did. */
  must<T>(question: string | object): T {
    return certain(this.ask<T>(question));
  }

  /** Loads a snapshot as it came, without reading it here. */
  load(snapshot: Uint8Array): Status {
    const parts = [this.#encoder.encode('{"load":'), snapshot, this.#encoder.encode("}")];
    return certain(JSON.parse(this.#decoder.decode(this.bytes(parts))));
  }
}

function certain<T>(answer: Answer<T>): T {
  if (answer.problem) throw new Error(answer.problem.message);
  return answer.data;
}
