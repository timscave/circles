import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Notice } from "./Notice";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});
const wait = (time: number) => act(() => vi.advanceTimersByTime(time));

test("what was done goes by itself after six seconds", () => {
  const dismiss = vi.fn();
  render(<Notice message="Conversation with Lea saved." onDismiss={dismiss} />);
  expect(screen.getByRole("status").textContent).toContain("Conversation with Lea saved.");
  wait(5999);
  expect(dismiss).not.toHaveBeenCalled();
  wait(1);
  expect(dismiss).toHaveBeenCalledOnce();
});

test("it stays while the pointer or the focus is on it", () => {
  const dismiss = vi.fn();
  render(<Notice message="Saved." onDismiss={dismiss} />);
  const notice = screen.getByRole("status");
  fireEvent.pointerEnter(notice);
  wait(60_000);
  fireEvent.pointerLeave(notice);
  act(() => screen.getByRole("button", { name: "Close" }).focus());
  wait(60_000);
  expect(dismiss).not.toHaveBeenCalled();
  act(() => screen.getByRole("button", { name: "Close" }).blur());
  wait(6000);
  expect(dismiss).toHaveBeenCalledOnce();
});

test("what went wrong stays until it is closed, and says what to do next", () => {
  const dismiss = vi.fn();
  render(<Notice refused message="It was not saved." next="Open it again." onDismiss={dismiss} />);
  expect(screen.getByRole("alert").textContent).toBe("It was not saved. Open it again.");
  wait(600_000);
  expect(dismiss).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(dismiss).toHaveBeenCalledOnce();
});
