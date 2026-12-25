import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";

// How long `waitFor` and `findBy…` wait: by default 1 s, which a busy machine passes.
configure({ asyncUtilTimeout: 20_000 });

// The checks under scripts/ run in Node, without a page.
if (typeof document !== "undefined") {
  afterEach(cleanup);

  // jsdom has no modal dialog: enough of one for what the page asks of it.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };

  // It draws nothing either, as a machine without WebGL, and knows nothing of the screen.
  HTMLCanvasElement.prototype.getContext = () => null;
  window.matchMedia ??= (media) =>
    Object.assign(new EventTarget(), { media, matches: false }) as MediaQueryList;
}
