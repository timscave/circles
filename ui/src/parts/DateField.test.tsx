import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { DateField, DateTimeField } from "./DateField";

test("a day reads in the words of the rules, and changes as a plain day", () => {
  const change = vi.fn();
  render(<DateField label="When" value="2026-12-24" text="Today" onChange={change} />);
  const field = screen.getByLabelText<HTMLInputElement>("When");
  expect(field.type).toBe("date");
  expect(field.value).toBe("2026-12-24");
  expect(screen.getByText("Today").getAttribute("aria-hidden")).toBe("true");
  fireEvent.change(field, { target: { value: "2026-12-26" } });
  // While a day is half typed the browser says nothing, and the day stays.
  fireEvent.change(field, { target: { value: "" } });
  expect(change.mock.calls).toEqual([["2026-12-26"]]);
});

test("a day and a time change together, as plain ones", () => {
  const change = vi.fn();
  render(
    <DateTimeField
      label="When"
      day="2026-12-24"
      time="10:00"
      text="Thu 24 Dec"
      onChange={change}
    />,
  );
  const field = screen.getByLabelText<HTMLInputElement>("When");
  expect(field.value).toBe("2026-12-24T10:00");
  fireEvent.change(field, { target: { value: "2027-01-05T15:30" } });
  expect(change.mock.calls).toEqual([["2027-01-05", "15:30"]]);
});

test("a day with no time keeps none until one is chosen", () => {
  const change = vi.fn();
  render(
    <DateTimeField label="When" day="2026-12-24" time="" text="Thu 24 Dec" onChange={change} />,
  );
  const field = screen.getByLabelText<HTMLInputElement>("When");
  fireEvent.change(field, { target: { value: "2026-12-26T00:00" } });
  fireEvent.change(field, { target: { value: "2026-12-26T09:15" } });
  expect(change.mock.calls).toEqual([
    ["2026-12-26", ""],
    ["2026-12-26", "09:15"],
  ]);
});

test("a click opens the calendar of the browser", () => {
  const open = vi.fn();
  render(<DateField label="When" value="" text="Choose a day" onChange={() => {}} />);
  const field = screen.getByLabelText<HTMLInputElement>("When");
  field.showPicker = open;
  fireEvent.click(field);
  expect(open).toHaveBeenCalledOnce();
});
