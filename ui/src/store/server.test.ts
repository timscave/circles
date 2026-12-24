import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { type Follower, httpServer, LostConnection, route } from "./server";

/** The browser's event stream, as far as the page uses it. */
class Stream extends EventTarget {
  static readonly CLOSED = 2;
  static opened: Stream[] = [];
  readyState = 1;
  onopen?: () => void;
  onerror?: () => void;

  constructor(readonly address: string) {
    super();
    Stream.opened.push(this);
  }
  close() {
    this.readyState = Stream.CLOSED;
  }
  send(name: string, data: string, lastEventId = "") {
    this.dispatchEvent(new MessageEvent(name, { data, lastEventId }));
  }
  /** The connection ended with an answer that is no stream, after which a browser gives up. */
  fail() {
    this.close();
    this.onerror?.();
  }
}

const latest = () => Stream.opened.at(-1) as Stream;
const follower = () =>
  ({ connected: vi.fn(), change: vi.fn(), restart: vi.fn() }) satisfies Follower;

beforeEach(() => {
  Stream.opened = [];
  vi.useFakeTimers();
  vi.stubGlobal("EventSource", Stream);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("a lost stream is opened again after the last change that came, later each time", () => {
  const heard = follower();
  const stop = httpServer.follow("a-7", heard);
  expect(latest().address).toBe("/v1/stream?after=a-7");
  latest().onopen?.();
  expect(heard.connected).toHaveBeenLastCalledWith(true);
  latest().send("change", '{"version":8}', "a-8");
  expect(heard.change).toHaveBeenCalledWith('{"version":8}');

  latest().fail();
  expect(heard.connected).toHaveBeenLastCalledWith(false);
  vi.advanceTimersByTime(250);
  expect(Stream.opened).toHaveLength(2);
  expect(latest().address).toBe("/v1/stream?after=a-8");
  latest().fail();
  vi.advanceTimersByTime(250);
  expect(Stream.opened).toHaveLength(2);
  vi.advanceTimersByTime(250);
  expect(Stream.opened).toHaveLength(3);

  latest().fail();
  stop();
  vi.advanceTimersByTime(60_000);
  expect(Stream.opened).toHaveLength(3);
});

test("a restart ends the stream", () => {
  const heard = follower();
  httpServer.follow("a-7", heard);
  latest().send("restart", "{}");
  expect(heard.restart).toHaveBeenCalledOnce();
  expect(latest().readyState).toBe(Stream.CLOSED);
});

test("the fields of the address are in it, and the others in the body", () => {
  expect(route("edit_person", { person: 8, city: null })).toEqual({
    path: "/v1/people/8",
    rest: { city: null },
  });
  expect(route("wait_a_week", { person: "Lea & Tom" }).path).toContain("/Lea%20%26%20Tom/");
});

test("a refusal is an answer, and any other failure is a lost connection", async () => {
  const answers = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", answers);
  const send = () => httpServer.write("add_circle", { name: "Choir" });
  answers.mockResolvedValueOnce(Response.json({ did: "Added Choir." }));
  expect(await send()).toEqual({ result: { did: "Added Choir." } });
  const [address, request] = answers.mock.lastCall ?? [];
  expect([address, request?.method, request?.body]).toEqual([
    "/v1/circles",
    "POST",
    '{"name":"Choir"}',
  ]);

  const problem = { code: "exists", message: "There is one." };
  answers.mockResolvedValueOnce(Response.json(problem, { status: 409 }));
  expect(await send()).toEqual({ problem });

  const unreachable = { code: "server_unreachable", message: "Circles is starting." };
  for (const lost of [
    () => Promise.resolve(Response.json(unreachable, { status: 503 })),
    () => Promise.resolve(new Response("No server", { status: 502 })),
    () => Promise.reject(new TypeError("Failed to fetch")),
    () => Promise.resolve(new Response('{"did":')),
  ]) {
    answers.mockImplementationOnce(lost);
    await expect(send()).rejects.toThrow(LostConnection);
  }
});
