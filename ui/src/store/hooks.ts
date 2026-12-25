import { useState } from "react";
import type { Problem, Reads, WriteResult, Writes } from "../api/generated";
import { useFromStore, useStore } from "./context";
import type { Answer } from "./rules";
import type { Seen, Store } from "./Store";
import type { WriteName } from "./server";

/**
 * The answer of a read, at once, and drawn again when it is another one. `problem` says why there is
 * none, as for a person who was deleted meanwhile.
 *
 *     const { data, problem } = useRead("get_person", { person: 12 });
 *
 * Without an input nothing is asked, for what is only shown sometimes.
 */
export function useRead<Name extends keyof Reads>(
  name: Name,
  input: Reads[Name]["input"],
): Answer<Reads[Name]["result"]>;
export function useRead<Name extends keyof Reads>(
  name: Name,
  input: Reads[Name]["input"] | undefined,
): Answer<Reads[Name]["result"]> | typeof NOT_ASKED;
export function useRead<Name extends keyof Reads>(
  name: Name,
  input: Reads[Name]["input"] | undefined,
) {
  return useFromStore((store) => (input ? store.read(name, input) : NOT_ASKED));
}
const NOT_ASKED: { readonly data?: undefined; readonly problem?: undefined } = {};

/**
 * Runs a write. It is shown at once and the notice says it. What is refused at once has a `problem`.
 *
 *     const run = useWrite();
 *     const { problem } = run("keep_promise", { promise: 41 });
 */
export const useWrite = (): Store["run"] => useStore().run;

export interface Preview {
  /** What it would do: its sentence, what to know, and the next contact of each person. */
  readonly result: WriteResult | undefined;
  /** Why it would be refused. */
  readonly problem: Problem | undefined;
}
const NO_PREVIEW: Preview = { result: undefined, problem: undefined };

/**
 * What a write would do, for a form that says it before it is saved. Nothing is changed. Without an
 * input there is nothing to tell yet.
 *
 *     const { result } = usePreview("log_conversation", people.length ? input : undefined);
 */
export function usePreview<Name extends WriteName>(
  name: Name,
  input: Writes[Name] | undefined,
): Preview {
  const answer = useFromStore((store) => (input ? store.preview(name, input) : undefined));
  return answer ? { result: answer.data, problem: answer.problem } : NO_PREVIEW;
}

/**
 * Asks once, for what a form starts from. A screen uses `useRead`, which is drawn again.
 *
 *     const ask = useAsk();
 *     const [title, setTitle] = useState(() => ask("get_thread", { thread }).data?.title ?? "");
 */
export const useAsk = (): Store["read"] => useStore().read;

/** What had been seen when the form was opened, for the `basedOn` of its write. */
export function useOpened(): Seen {
  const store = useStore();
  return useState(() => store.seen())[0];
}

/** Today, as `2026-12-22`: the first value of a field for a day. */
export const useToday = (): string => useFromStore((store) => store.status().now.slice(0, 10));

/** A day he picked, in the words of a `DateField`: `Today`, `Thu 24 Dec · 10:00`. */
export const useDay = (day: string, time?: string): string =>
  useFromStore((store) => (day ? (store.day(day, time).data ?? "") : ""));

/** Whether the server is there, and how many writes wait for it. */
export function useConnection(): { readonly connected: boolean; readonly waiting: number } {
  return {
    connected: useFromStore((store) => store.connected()),
    waiting: useFromStore((store) => store.waiting()),
  };
}
