import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createHashRouter } from "react-router";
import rules from "../wasm/circles.wasm?url";
import { App } from "./App";
import { routes } from "./routes";
import { Opening } from "./store/Opening";
import { httpServer } from "./store/server";

const element = document.getElementById("root");
if (!element) throw new Error("index.html has no #root element");

/** `npm run dev:mock` needs no server. A build for use leaves it out. */
const opening =
  import.meta.env.MODE === "mock"
    ? await (await import("./mock/open")).openMock()
    : new Opening(httpServer, rules);

// The fonts are in the bundle. With them there first, nothing moves after the first drawing.
const fonts = ["IBM Plex Sans", "IBM Plex Mono"].flatMap((family) =>
  [400, 500, 600].map((weight) => document.fonts.load(`${weight} 14px "${family}"`)),
);
await Promise.allSettled(fonts);

createRoot(element).render(
  <StrictMode>
    <App router={createHashRouter(routes)} opening={opening} />
  </StrictMode>,
);
