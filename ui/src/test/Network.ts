import type { StandIn, Written } from "../mock/StandIn";
import {
  type Follower,
  type Input,
  LostConnection,
  type Outcome,
  type Server,
  type WriteName,
} from "../store/server";

interface Request {
  /** Runs it on the server, once it gets there. */
  readonly run: () => unknown;
  readonly done: (answer: never) => void;
  readonly lost: (error: Error) => void;
  /** What the server answered, on its way back. */
  answer?: { readonly value: unknown };
}

/** An address book at a version, as the server writes it. */
export interface BookThen {
  readonly version: number;
}

/**
 * A server with a network in front of it where nothing moves by itself: the test says what arrives,
 * what is lost and when. The server is the stand-in of the mock mode, so it runs the real rules.
 */
export class Network implements Server {
  /** The address book at each version it ever had. */
  readonly history = new Map<number, string>();
  readonly #standIn: StandIn;
  readonly #requests: Request[] = [];
  #stream: { at: string; readonly follower: Follower; open: boolean } | undefined;

  constructor(standIn: StandIn) {
    this.#standIn = standIn;
    this.#remember();
  }

  // ---- What the store sees ----

  readonly snapshot = (): Promise<Uint8Array> => this.#ask(() => this.#standIn.snapshot());
  readonly write = (name: WriteName, input: Input): Promise<Outcome> =>
    this.#ask(() => this.writeThere({ name, input }));

  readonly follow = (at: string, follower: Follower): (() => void) => {
    const stream = { at, follower, open: false };
    this.#stream = stream;
    return () => {
      if (this.#stream === stream) this.#stream = undefined;
    };
  };

  #ask<T>(run: () => unknown): Promise<T> {
    return new Promise<T>((done, lost) => {
      this.#requests.push({ run, done, lost });
    });
  }

  // ---- What the test does ----

  /** What anybody writes on the server itself. */
  writeThere(written: Written): Outcome {
    const outcome = this.#standIn.write(written);
    this.#remember();
    return outcome;
  }

  /** A request gets to the server, which answers it. */
  arrive(at = 0): boolean {
    const going = this.#requests.filter((one) => !one.answer);
    const one = going[at % going.length];
    if (one) one.answer = { value: one.run() };
    return one !== undefined;
  }

  /** An answer gets back to the page. */
  answer(at = 0): boolean {
    const back = this.#requests.filter((one) => one.answer);
    return this.#end(back[at % back.length], (one) => one.done(one.answer?.value as never));
  }

  /** The connection of a request breaks, before or after the server had it. */
  lose(at = 0): boolean {
    const one = this.#requests[at % this.#requests.length];
    return this.#end(one, ({ lost }) => lost(new LostConnection("The test cut it.")));
  }

  #end(one: Request | undefined, end: (one: Request) => void): boolean {
    if (!one) return false;
    this.#requests.splice(this.#requests.indexOf(one), 1);
    end(one);
    return true;
  }

  /** The stream opens, or gives its next change. */
  event(): boolean {
    const stream = this.#stream;
    if (!stream) return false;
    if (!stream.open) {
      stream.open = true;
      stream.follower.connected(true);
      return true;
    }
    const [next] = this.#standIn.missed(stream.at);
    if (!next) return false;
    stream.at = next.at;
    stream.follower.change(JSON.stringify(next));
    return true;
  }

  /** The stream breaks. It comes back where it was. */
  cut() {
    if (!this.#stream?.open) return;
    this.#stream.open = false;
    this.#stream.follower.connected(false);
  }

  /** The server says that the page is too far behind. */
  restart() {
    const stream = this.#stream;
    this.#stream = undefined;
    stream?.follower.restart();
  }

  now<Book extends BookThen>(): Book {
    return JSON.parse(new TextDecoder().decode(this.#standIn.snapshot())).book;
  }

  #remember() {
    const book = this.now();
    this.history.set(book.version, JSON.stringify(book));
  }
}
