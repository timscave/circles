import { type Problem, ROUTES, type WriteResult, type Writes } from "../api/generated";

export type WriteName = keyof Writes;
export type Input = Readonly<Record<string, unknown>>;

/** What became of a write. */
export type Outcome =
  | { readonly result: WriteResult; readonly problem?: undefined }
  | { readonly problem: Problem; readonly result?: undefined };

/** Nobody answered: it may have been done or not, and can be asked again. */
export class LostConnection extends Error {}

/** What comes while the stream is followed. */
export interface Follower {
  /** The stream is there, or is lost and being looked for. */
  readonly connected: (is: boolean) => void;
  /** The data of a change, as it came. */
  readonly change: (data: string) => void;
  /** Load the snapshot again: too much was missed, or it is another server. The stream has ended. */
  readonly restart: () => void;
}

/** What the store asks of the server that has the address book. */
export interface Server {
  readonly snapshot: () => Promise<Uint8Array>;
  /** Follows the changes after an `at`, until the function it gives back is called. */
  readonly follow: (at: string, follower: Follower) => () => void;
  readonly write: (name: WriteName, input: Input) => Promise<Outcome>;
}

const isProblem = (body: unknown): body is Problem =>
  typeof body === "object" && body !== null && "code" in body && "message" in body;

/** The refusal of an answer that is none. The shell says `server_unreachable` in a server's place. */
export async function refusal(response: Response): Promise<Problem> {
  const body: unknown = await response.json().catch(() => undefined);
  if (isProblem(body) && (body.code as string) !== "server_unreachable") return body;
  throw new LostConnection(`No answer of Circles: ${response.status}`);
}

/** Any way a request can fail before it has an answer is a lost connection. */
export async function send(address: string, request?: RequestInit): Promise<Response> {
  try {
    return await fetch(address, request);
  } catch (error) {
    throw new LostConnection("The request had no answer.", { cause: error });
  }
}

export async function whole<T>(body: Promise<T>): Promise<T> {
  try {
    return await body;
  } catch (error) {
    throw new LostConnection("The answer was cut off.", { cause: error });
  }
}

/** The address of a write with its fields in it, and the fields that are left. */
export function route(name: WriteName, input: Input): { path: string; rest: Input } {
  const rest: Record<string, unknown> = { ...input };
  const path = ROUTES[name].path.replace(/\{(\w+)\}/g, (_, field: string) => {
    const value = rest[field];
    delete rest[field];
    return encodeURIComponent(String(value));
  });
  return { path, rest };
}

const FIRST_WAIT = 250;
const LONGEST_WAIT = 4000;
/** How long to wait before the next try, longer each time. */
export const waitBefore = (tries: number): number =>
  Math.min(FIRST_WAIT * 2 ** Math.max(0, tries - 1), LONGEST_WAIT);

/** `circles serve`, at the address the page came from. Whoever hosts the page adds the token (D4). */
export const httpServer: Server = {
  async snapshot() {
    const response = await send("/v1/snapshot");
    if (!response.ok) throw new Error((await refusal(response)).message);
    return new Uint8Array(await whole(response.arrayBuffer()));
  },

  async write(name, input) {
    const { path, rest } = route(name, input);
    const response = await send(path, {
      method: ROUTES[name].method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(rest),
    });
    if (!response.ok) return { problem: await refusal(response) };
    return { result: await whole(response.json()) };
  },

  follow(at, follower) {
    let last = at;
    let tries = 0;
    let source: EventSource;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const open = () => {
      source = new EventSource(`/v1/stream?after=${encodeURIComponent(last)}`);
      source.onopen = () => {
        tries = 0;
        follower.connected(true);
      };
      source.addEventListener("change", (event) => {
        last = event.lastEventId;
        follower.change(event.data);
      });
      source.addEventListener("restart", () => {
        source.close();
        follower.restart();
      });
      source.onerror = () => {
        // The browser would wait for seconds, and gives up after an answer that is no stream.
        source.close();
        follower.connected(false);
        tries += 1;
        timer = setTimeout(open, waitBefore(tries));
      };
    };
    open();
    return () => {
      clearTimeout(timer);
      source.close();
    };
  },
};
