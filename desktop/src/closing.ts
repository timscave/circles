/**
 * Closing a window whose page has something to save. The page only holds the window back, as it would
 * a browser's. So the window tries again until the page lets it go, which takes milliseconds, and
 * after a moment it asks. It goes on trying behind the question.
 */

/** How long the window waits without a word. */
export const MOMENT = 1500;
const AGAIN = 50;

export interface Dependencies {
  /** Tries to close the window. */
  close(): void;
  /** Asks whether to `stay` or to close `anyway`. */
  ask(): void;
}

export class Closing {
  #since: number | undefined;
  #timer: NodeJS.Timeout | undefined;
  #asking = false;
  #anyway = false;
  readonly #deps: Dependencies;

  constructor(deps: Dependencies) {
    this.#deps = deps;
  }

  get asking(): boolean {
    return this.#asking;
  }

  /** The window is about to close, for whatever reason. */
  begin(): void {
    this.#since ??= Date.now();
  }

  /** The page holds the window back. Says whether it goes all the same. */
  held(): boolean {
    // A reload is held back too, and is not tried again.
    if (this.#since === undefined) return false;
    if (this.#anyway) return true;
    if (!this.#asking && Date.now() - this.#since >= MOMENT) {
      this.#asking = true;
      this.#deps.ask();
    }
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#deps.close(), AGAIN);
    return false;
  }

  stay(): void {
    clearTimeout(this.#timer);
    this.#since = undefined;
    this.#asking = false;
  }

  anyway(): void {
    this.#anyway = true;
    this.#deps.close();
  }
}
