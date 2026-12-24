import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Closing, MOMENT } from "../src/closing.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A window, and a page that holds it back while it has something to save. */
function open({ saving }: { saving: boolean }) {
  const window = { saving, open: true, asked: 0 };
  const close = () => {
    closing.begin();
    if (!window.saving || closing.held()) window.open = false;
  };
  const ask = () => {
    window.asked += 1;
  };
  const closing = new Closing({ close, ask });
  return { window, closing, close };
}

describe("closing the window", () => {
  it("is done at once when nothing waits", () => {
    const { window, close } = open({ saving: false });
    close();
    expect(window).toMatchObject({ open: false, asked: 0 });
  });

  it("waits for what is on its way, without a word", () => {
    const { window, close } = open({ saving: true });
    close();
    vi.advanceTimersByTime(300);
    expect(window).toMatchObject({ open: true, asked: 0 });
    window.saving = false;
    vi.advanceTimersByTime(100);
    expect(window).toMatchObject({ open: false, asked: 0 });
  });

  it("asks once, and closes by itself when everything is saved after all", () => {
    const { window, closing, close } = open({ saving: true });
    close();
    vi.advanceTimersByTime(MOMENT + 100);
    close();
    vi.advanceTimersByTime(60_000);
    expect(window).toMatchObject({ open: true, asked: 1 });
    expect(closing.asking).toBe(true);
    window.saving = false;
    vi.advanceTimersByTime(100);
    expect(window.open).toBe(false);
  });

  it("stays when told to, and asks again the next time", () => {
    const { window, closing, close } = open({ saving: true });
    close();
    vi.advanceTimersByTime(MOMENT + 100);
    closing.stay();
    window.saving = false;
    vi.advanceTimersByTime(60_000);
    expect(window).toMatchObject({ open: true, asked: 1 });
    expect(closing.asking).toBe(false);
    window.saving = true;
    close();
    vi.advanceTimersByTime(MOMENT - 100);
    expect(window.asked).toBe(1);
    vi.advanceTimersByTime(200);
    expect(window.asked).toBe(2);
  });

  it("closes without them when told to", () => {
    const { window, closing, close } = open({ saving: true });
    close();
    vi.advanceTimersByTime(MOMENT + 100);
    closing.anyway();
    expect(window.open).toBe(false);
  });

  it("does not follow a reload that was held back", () => {
    const { window, closing } = open({ saving: true });
    expect(closing.held()).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect(window).toMatchObject({ open: true, asked: 0 });
  });
});
