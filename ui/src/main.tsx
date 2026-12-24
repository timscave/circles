import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createHashRouter, RouterProvider } from "react-router";
import { routes } from "./routes";

const element = document.getElementById("root");
if (!element) throw new Error("index.html has no #root element");

// The fonts are in the bundle. With them there first, nothing moves after the first drawing.
const fonts = ["IBM Plex Sans", "IBM Plex Mono"].flatMap((family) =>
  [400, 500, 600].map((weight) => document.fonts.load(`${weight} 14px "${family}"`)),
);
await Promise.allSettled(fonts);

createRoot(element).render(
  <StrictMode>
    <RouterProvider router={createHashRouter(routes)} />
  </StrictMode>,
);
