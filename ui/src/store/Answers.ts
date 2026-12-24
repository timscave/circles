import type { Answer, Rules } from "./rules";

interface Kept {
  turn: number;
  readonly text: string;
  readonly answer: Answer<unknown>;
}

/** More answers than any screen shows at once. */
const MOST = 100;

/** The answers of the rules, each worked out once for a state of the address book. */
export class Answers {
  readonly #rules: Rules;
  /** The one asked for last is the last one. */
  readonly #kept = new Map<string, Kept>();

  constructor(rules: Rules) {
    this.#rules = rules;
  }

  /** The same object until the answer is another one, so that what did not change is not drawn. */
  get<T>(question: object, turn: number): Answer<T> {
    const key = JSON.stringify(question);
    let kept = this.#kept.get(key);
    if (kept?.turn !== turn) {
      const text = this.#rules.text(key);
      if (kept?.text === text) kept.turn = turn;
      else kept = { turn, text, answer: JSON.parse(text) };
    }
    this.#kept.delete(key);
    this.#kept.set(key, kept);
    if (this.#kept.size > MOST) this.#kept.delete(this.#kept.keys().next().value ?? key);
    return kept.answer as Answer<T>;
  }
}
