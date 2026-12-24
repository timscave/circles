#!/usr/bin/env node
/*
 * A stand-in for `circles serve`, for the tests and `npm run smoke -- --fake`. It keeps the contract
 * of docs/architecture/desktop.md for finding, starting and stopping, and has a few routes of its own
 * to look at the shell from the other side. A file named `broken` in the data directory makes it fail
 * to start, and one named `slow` makes it late. CIRCLES_FAKE_VERSION is the version it says it is.
 */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const version = process.env.CIRCLES_FAKE_VERSION ?? "1.2.0";
const [command, ...rest] = process.argv.slice(2);
if (command === "--version") {
  console.log(`circles ${version}`);
  process.exit(0);
}
const at = rest.indexOf("--data-dir");
const data = at >= 0 ? rest[at + 1] : process.env.CIRCLES_DATA_DIR;
if (command !== "serve" || !data) {
  console.error("usage: circles serve --data-dir <directory>");
  process.exit(2);
}
mkdirSync(data, { recursive: true });

if (existsSync(join(data, "broken"))) {
  console.error("broken on purpose");
  process.exit(1);
}

const lock = join(data, "circles.lock");
try {
  const holder = Number(readFileSync(lock, "utf8"));
  process.kill(holder, 0);
  console.error(`another server (pid ${holder}) has this data directory`);
  process.exit(3);
} catch {
  writeFileSync(lock, String(process.pid));
}
if (existsSync(join(data, "slow"))) await sleep(500);

const token = randomBytes(24).toString("hex");
/** Which run of the server this is, at the front of every `at`. */
const run = randomBytes(8).toString("hex");
let streams = 0;

function events(request, response) {
  streams += 1;
  const after = new URL(request.url, "http://localhost").searchParams.get("after");
  let version = Number((request.headers["last-event-id"] ?? after ?? "").split("-")[1] ?? 0);
  response.writeHead(200, { "content-type": "text/event-stream" });
  const send = () => {
    version += 1;
    const data = { version, did: "Changed.", agent: null, patch: {} };
    response.write(`event: change\nid: ${run}-${version}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  send();
  const timer = setInterval(send, 100);
  response.on("close", () => {
    clearInterval(timer);
    streams -= 1;
  });
}

const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  const json = (status, body, headers = {}) => {
    response.writeHead(status, { "content-type": "application/json", ...headers });
    response.end(JSON.stringify(body));
  };
  if (pathname === "/v1/health") return json(200, { app: "circles", version, pid: process.pid });
  if (request.headers.authorization !== `Bearer ${token}`)
    return json(401, { code: "unauthorized" });
  if (pathname === "/v1/stream") return events(request, response);
  if (pathname === "/v1/snapshot") return json(200, { at: `${run}-1`, now: null, book: {} });
  if (pathname === "/v1/streams") return json(200, { streams });
  if (pathname === "/v1/nothing") return response.writeHead(204).end();
  if (pathname === "/v1/admin/export") {
    return json(
      200,
      { exported: true },
      { "content-disposition": 'attachment; filename="circles.json"' },
    );
  }
  if (pathname === "/v1/echo") {
    let body = "";
    for await (const chunk of request) body += chunk;
    const { method, url, headers } = request;
    return json(200, { method, url, headers, body }, { "x-token": `it is ${token}` });
  }
  json(404, { code: "not_found" });
});

server.listen(0, "127.0.0.1", () => {
  const { port } = server.address();
  const info = { pid: process.pid, port, url: `http://127.0.0.1:${port}`, token, version };
  const path = join(data, "server.json");
  writeFileSync(`${path}.new`, JSON.stringify(info), { mode: 0o600 });
  renameSync(`${path}.new`, path);
});

process.on("SIGTERM", () => {
  rmSync(join(data, "server.json"), { force: true });
  rmSync(lock, { force: true });
  process.exit(0);
});
