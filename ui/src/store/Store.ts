import type { Problem, Reads, WriteResult, Writes } from "../api/generated";
import { Answers } from "./Answers";
import type { Answer, Rules, Status } from "./rules";
import {
  type Input,
  LostConnection,
  type Outcome,
  type Server,
  type WriteName,
  waitBefore,
} from "./server";

/** A write as the page did it, and later as the server did. */
export type Sent = Outcome & {
  /** The server's word. The same refusal, for a write that the page refused already. */
  readonly answer: Promise<Outcome>;
};

/** What he had seen when a form was opened. */
export interface Seen {
  readonly version: number;
  /** How many writes of the page were in it. */
  readonly writes: number;
}

export interface WriteOptions {
  /** Refuse it when what it touches changed since. From `useOpened`. */
  readonly basedOn?: Seen;
  /**
   * The form shows the refusal it is given, so the notice does not. A refusal of the server comes
   * when the form is closed, and is in the notice either way.
   */
  readonly quiet?: boolean;
}

export interface StoreNotice {
  readonly id: number;
  readonly message: string;
  /** What to do after a refusal. */
  readonly next: string | undefined;
  readonly refused: boolean;
}

interface Waiting {
  readonly number: number;
  readonly key: string;
  readonly name: WriteName;
  readonly basedOn: Seen | undefined;
  readonly done: (outcome: Outcome) => void;
}

const MINUTE = 60_000;
/** How often a write is tried, about two seconds, before the notice says that it is not saved. */
const PATIENCE = 4;
/** How many own writes are remembered for forms that were opened before them. */
const OWN = 200;

function newKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** What this computer's clock shows, as the rules take it: `2026-12-22T14:30`. */
export function clock(): string {
  const now = new Date();
  const two = (part: number) => String(part).padStart(2, "0");
  const day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  return `${day}T${two(now.getHours())}:${two(now.getMinutes())}`;
}

/**
 * The address book as the page shows it, and the way to change it. The rules hold it, and this
 * carries what comes and goes between them, the server and the screens.
 */
export class Store {
  readonly #rules: Rules;
  readonly #server: Server;
  readonly #listeners = new Set<() => void>();
  readonly #answers: Answers;
  readonly #queue: Waiting[] = [];
  /** The versions the page's own writes took. */
  #own: { readonly number: number; readonly version: number }[] = [];
  #writes = 0;
  #sending = false;
  #status: Status;
  #connected = false;
  #notice: StoreNotice | undefined;
  #unfollow: (() => void) | undefined;
  /** While the address book is loaded again. */
  #loading: Promise<void> | undefined;
  readonly #closed = new AbortController();
  /** What waits for its next try. */
  readonly #pauses = new Set<() => void>();

  constructor(rules: Rules, server: Server, snapshot: Uint8Array) {
    this.#rules = rules;
    this.#answers = new Answers(rules);
    this.#server = server;
    this.#status = rules.load(snapshot);
    this.#tick();
    this.#follow();
    this.#watchTheClock();
    this.#holdTheWindow();
  }

  close() {
    this.#closed.abort();
    this.#unfollow?.();
    this.#wake();
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly status = (): Status => this.#status;
  readonly connected = (): boolean => this.#connected;
  readonly notice = (): StoreNotice | undefined => this.#notice;
  /** How many writes wait for the server. */
  readonly waiting = (): number => this.#queue.length;

  readonly dismissNotice = () => {
    this.#notice = undefined;
    this.#tell();
  };

  seen(): Seen {
    return { version: this.#status.version, writes: this.#writes };
  }

  // ---- Reading ----

  /** What the address book answers. The same object until the answer is another one. */
  readonly read = <Name extends keyof Reads>(
    name: Name,
    input: Reads[Name]["input"],
  ): Answer<Reads[Name]["result"]> => {
    return this.#answers.get({ read: { name, input } }, this.#status.turn);
  };

  /** What a write would do. */
  preview<Name extends WriteName>(name: Name, input: Writes[Name]): Answer<WriteResult> {
    return this.#answers.get({ preview: { name, input } }, this.#status.turn);
  }

  /** A day he picked, in words. */
  day(day: string, time: string | undefined): Answer<string> {
    return this.#answers.get({ day: { day, time } }, this.#status.turn);
  }

  // ---- Writing ----

  /** Shows a write at once and sends it. What the rules refuse is not sent. */
  readonly run = <Name extends WriteName>(
    name: Name,
    input: Writes[Name],
    { basedOn, quiet }: WriteOptions = {},
  ): Sent => {
    this.#tick();
    this.#writes += 1;
    const number = this.#writes;
    const shown = this.#rules.ask<{ result: WriteResult; status: Status }>({
      write: { number, call: { name, input } },
    });
    if (shown.problem) {
      const { problem } = shown;
      if (!quiet) this.#refuse(number, problem);
      return { problem, answer: Promise.resolve({ problem }) };
    }
    const { result, status } = shown.data;
    this.#status = status;
    this.#say(number, result);
    const answer = new Promise<Outcome>((done) => {
      this.#queue.push({ number, key: newKey(), name, basedOn, done });
    });
    this.#tell();
    this.#send();
    return { result, answer };
  };

  #say(id: number, { did }: WriteResult) {
    this.#notice = { id, message: did, next: undefined, refused: false };
  }

  /** What is only here would be lost with the window. */
  #sayLate(id: number) {
    const next = "Circles does not answer. It is saved as soon as it does.";
    this.#notice = { id, message: "This is not saved yet.", next, refused: true };
    this.#tell();
  }

  #refuse(id: number, { message, next }: Problem) {
    this.#notice = { id, message, next: next ?? undefined, refused: true };
    this.#tell();
  }

  /** Sends what waits, one at a time and in order. */
  async #send() {
    if (this.#sending) return;
    this.#sending = true;
    for (let one = this.#queue[0]; one; one = this.#queue[0]) {
      const outcome = await this.#deliver(one);
      if (!outcome) break;
      this.#queue.shift();
      this.#settle(one, outcome);
      one.done(outcome);
    }
    this.#sending = false;
  }

  /** The server's answer to a write, however often it has to be asked. Nothing once it is closed. */
  async #deliver({ number, key, name, basedOn }: Waiting): Promise<Outcome | undefined> {
    for (let tries = 1; !this.#closed.signal.aborted; tries += 1) {
      // An address book that is on its way may be from before this write.
      await this.#loading;
      const sent = this.#rules.ask<Input>({ send: { number } });
      if (sent.problem) return { problem: sent.problem };
      try {
        return await this.#server.write(name, {
          ...sent.data,
          patch: true,
          idempotency_key: key,
          ...(basedOn && { based_on: this.#basedOn(basedOn) }),
        });
      } catch (error) {
        if (!(error instanceof LostConnection)) throw error;
        if (tries === PATIENCE) this.#sayLate(number);
        await this.#pause(tries);
      }
    }
    return undefined;
  }

  #settle({ number }: Waiting, { result, problem }: Outcome) {
    if (problem) {
      this.#status = this.#rules.must({ refused: { number } });
      this.#refuse(number, problem);
    } else {
      this.#own = [...this.#own.slice(-OWN), { number, version: result.version }];
      this.#status = this.#rules.must({ done: { number, result } });
      // One that was closed, or followed by another, does not come back.
      if (this.#notice?.id === number && this.#notice.message !== result.did) {
        this.#say(number, result);
      }
    }
    this.#moved();
  }

  /** The version a form was opened on. The page's own writes that it showed are no surprise. */
  #basedOn({ version, writes }: Seen): number {
    const shown = this.#own.filter(({ number }) => number <= writes);
    return Math.max(version, ...shown.map((one) => one.version));
  }

  /** What waits is only here, so the page does not go away before it is saved. */
  #holdTheWindow() {
    const hold = (event: Event) => {
      if (this.waiting() > 0) event.preventDefault();
    };
    const { signal } = this.#closed;
    globalThis.window?.addEventListener("beforeunload", hold, { signal });
  }

  // ---- The clock ----

  /** Shows everything for the minute it is, unless the server's clock stands still. */
  readonly #tick = () => {
    const now = this.#status.fixed ?? clock();
    if (now === this.#status.now) return;
    this.#status = this.#rules.must({ now: { now } });
    this.#tell();
  };

  #watchTheClock() {
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(
        () => {
          this.#tick();
          next();
        },
        MINUTE - (Date.now() % MINUTE),
      );
    };
    next();
    const { signal } = this.#closed;
    signal.addEventListener("abort", () => clearTimeout(timer));
    // No timer runs while the computer sleeps.
    globalThis.window?.addEventListener("focus", this.#tick, { signal });
    globalThis.window?.addEventListener("visibilitychange", this.#tick, { signal });
  }

  // ---- Following ----

  #follow() {
    this.#unfollow?.();
    this.#unfollow = this.#server.follow(this.#status.at, {
      connected: (is) => {
        if (is === this.#connected) return;
        this.#connected = is;
        if (is) this.#wake();
        this.#tell();
      },
      change: (data) => {
        this.#status = this.#rules.must(`{"change":${data}}`);
        this.#moved();
      },
      restart: () => this.#reload(),
    });
  }

  #reload() {
    this.#loading ??= this.#load().finally(() => {
      this.#loading = undefined;
    });
  }

  async #load() {
    this.#unfollow?.();
    for (let tries = 1; !this.#closed.signal.aborted; tries += 1) {
      try {
        const snapshot = await this.#server.snapshot();
        if (this.#closed.signal.aborted) return;
        this.#status = this.#rules.load(snapshot);
        this.#follow();
        this.#tell();
        return;
      } catch (error) {
        if (!(error instanceof LostConnection)) console.error(error);
        await this.#pause(tries);
      }
    }
  }

  /** Until the next try, or until the connection is back. */
  #pause(tries: number): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.#pauses.delete(done);
        resolve();
      };
      const timer = setTimeout(done, waitBefore(tries));
      this.#pauses.add(done);
    });
  }

  #wake() {
    for (const done of [...this.#pauses]) done();
  }

  #moved() {
    if (this.#status.lost) this.#reload();
    this.#tell();
  }

  #tell() {
    for (const listener of [...this.#listeners]) listener();
  }
}
