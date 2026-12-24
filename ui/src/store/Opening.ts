import { compile, Rules } from "./rules";
import { Store } from "./Store";
import { LostConnection, type Server, waitBefore } from "./server";

export interface Opened {
  readonly store?: Store;
  /** Why it is not open yet, once there is something to say. */
  readonly failure?: { readonly title: string; readonly text: string };
}

/** How long the server may take to start before the page says that it waits for it. */
const PATIENCE = 1500;

/**
 * The address book on its way: the rules and the snapshot, loaded side by side. A server that does
 * not answer is asked again until it does. Anything else waits for `again`.
 */
export class Opening {
  readonly #server: Server;
  readonly #module: string | WebAssembly.Module;
  readonly #listeners = new Set<() => void>();
  #rules: Promise<Rules> | undefined;
  #opened: Opened = {};
  /** Ends the wait for the next try. */
  #now: (() => void) | undefined;
  #trying = false;

  /** `module` is the rules, or where they are. */
  constructor(server: Server, module: string | WebAssembly.Module) {
    this.#server = server;
    this.#module = module;
    void this.#open();
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly opened = (): Opened => this.#opened;

  readonly again = () => {
    this.#now?.();
    void this.#open();
  };

  async #open() {
    if (this.#trying) return;
    this.#trying = true;
    const began = Date.now();
    for (let tries = 1; !this.#opened.store; tries += 1) {
      try {
        this.#set({ store: await this.#start() });
      } catch (error) {
        if (!(error instanceof LostConnection)) {
          console.error(error);
          const text = error instanceof Error ? error.message : String(error);
          this.#set({ failure: { title: "Your address book could not be opened.", text } });
          break;
        }
        if (Date.now() - began >= PATIENCE) {
          const text = "It opens by itself as soon as Circles answers.";
          this.#set({ failure: { title: "Circles does not answer.", text } });
        }
        await this.#wait(tries);
      }
    }
    this.#trying = false;
  }

  async #start(): Promise<Store> {
    this.#rules ??= this.#load();
    const rules = this.#rules.catch((error) => {
      this.#rules = undefined;
      throw error;
    });
    const [ready, snapshot] = await Promise.all([rules, this.#server.snapshot()]);
    return new Store(ready, this.#server, snapshot);
  }

  async #load(): Promise<Rules> {
    const module = this.#module;
    return Rules.start(typeof module === "string" ? await compile(module) : module);
  }

  #wait(tries: number): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, waitBefore(tries));
      this.#now = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  }

  #set(opened: Opened) {
    this.#opened = opened;
    for (const listener of [...this.#listeners]) listener();
  }
}
