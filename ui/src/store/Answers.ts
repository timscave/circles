import type { Answer, Rules } from "./rules";

interface Kept {
  turn: number;
  readonly text: string;
  readonly answer: Answer<unknown>;
}

/** More answers than any screen shows at once. */
const MOST = 100;

type Parts = Readonly<Record<string, unknown>>;

const partsOf = (value: unknown): Parts | undefined =>
  typeof value === "object" && value !== null ? (value as Parts) : undefined;

/**
 * `next`, made of the parts of `before` that are the same in it, so that only what changed is drawn
 * again. The records of a list are found by their number, wherever they moved to.
 */
export function shared(before: unknown, next: unknown): unknown {
  const old = partsOf(before);
  const fresh = partsOf(next);
  if (!old || !fresh || Array.isArray(old) !== Array.isArray(fresh)) return next;
  const byId = Array.isArray(old) && new Map(old.map((one) => [partsOf(one)?.id, one]));
  const entries = Object.entries(fresh).map(([key, value]) => {
    const id = byId && partsOf(value)?.id;
    return [key, shared(byId && id !== undefined ? byId.get(id) : old[key], value)] as const;
  });
  const isSame =
    entries.length === Object.keys(old).length &&
    entries.every(([key, value]) => key in old && old[key] === value);
  if (isSame) return before;
  return Array.isArray(fresh) ? entries.map(([, value]) => value) : Object.fromEntries(entries);
}

/** The answers of the rules, each worked out once for a state of the address book. */
export class Answers {
  readonly #rules: Rules;
  /** The one asked for last is the last one. */
  readonly #kept = new Map<string, Kept>();

  constructor(rules: Rules) {
    this.#rules = rules;
  }

  /** The same object until the answer is another one, and in another one the same parts. */
  get<T>(question: object, turn: number): Answer<T> {
    const key = JSON.stringify(question);
    let kept = this.#kept.get(key);
    if (kept?.turn !== turn) {
      const text = this.#rules.text(key);
      if (kept?.text === text) kept.turn = turn;
      else kept = { turn, text, answer: shared(kept?.answer, JSON.parse(text)) as Answer<T> };
    }
    this.#kept.delete(key);
    this.#kept.set(key, kept);
    if (this.#kept.size > MOST) this.#kept.delete(this.#kept.keys().next().value ?? key);
    return kept.answer as Answer<T>;
  }
}
