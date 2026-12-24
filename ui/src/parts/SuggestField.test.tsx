import { screen } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { fitting, ORGANIZATIONS } from "../gallery/sample";
import { draw } from "../test/page";
import { SuggestField } from "./SuggestField";

function setUp(props: { readonly warning?: string; readonly isKnown?: boolean } = {}) {
  const pick = vi.fn();
  const make = vi.fn();
  function Organization() {
    const [text, setText] = useState("");
    return (
      <SuggestField
        label="Organization"
        value={text}
        onChange={setText}
        options={text === "" ? [] : fitting(ORGANIZATIONS, text)}
        onPick={(option) => {
          setText(option.name);
          pick(option.id);
        }}
        onNew={props.isKnown ? undefined : make}
        warning={props.warning}
      />
    );
  }
  const { user } = draw(<Organization />);
  return { user, pick, make, field: screen.getByRole("combobox", { name: "Organization" }) };
}

const lines = () => screen.queryAllByRole("option").map((line) => line.textContent);
const lit = (field: HTMLElement) =>
  document.getElementById(field.getAttribute("aria-activedescendant") ?? "")?.textContent;

test("typing opens the list, with a last line that makes what was typed", async () => {
  const { user, field } = setUp();
  await user.click(field);
  expect(field.getAttribute("aria-expanded")).toBe("false");
  await user.keyboard("cor");
  expect(field.getAttribute("aria-expanded")).toBe("true");
  expect(lines()).toEqual([
    "Corner BakeryBakery · Ghent · 3 people",
    "Corner BooksBookshop · Bruges · 1 person",
    "+ Create “cor” as a new organization",
  ]);
});

test("the arrows go round the lines, and Enter takes one", async () => {
  const { user, field, pick } = setUp();
  await user.click(field);
  await user.keyboard("cor");
  expect(lit(field)).toMatch(/^Corner Bakery/);
  await user.keyboard("{ArrowDown}");
  expect(lit(field)).toMatch(/^Corner Books/);
  await user.keyboard("{ArrowDown}{ArrowDown}");
  expect(lit(field)).toMatch(/^Corner Bakery/);
  await user.keyboard("{ArrowUp}");
  expect(lit(field)).toMatch(/^\+ Create/);
  await user.keyboard("{ArrowUp}{Enter}");
  expect(pick.mock.calls).toEqual([[2]]);
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(document.activeElement).toBe(field);
});

test("Enter on the last line makes a new one", async () => {
  const { user, field, make } = setUp();
  await user.click(field);
  await user.keyboard(" Mill Lane {Enter}");
  expect(make.mock.calls).toEqual([["Mill Lane"]]);
});

test("a name that is there is not offered as a new one", async () => {
  const { user, field } = setUp();
  await user.click(field);
  await user.keyboard("Hill School");
  expect(lines()).toEqual(["Hill SchoolSchool · Ghent · 2 people"]);
});

test("Esc closes the list and keeps the text, and an arrow opens it again", async () => {
  const { user, field } = setUp();
  await user.click(field);
  await user.keyboard("cor{Escape}");
  expect(screen.queryByRole("listbox")).toBeNull();
  expect((field as HTMLInputElement).value).toBe("cor");
  await user.keyboard("{ArrowDown}");
  expect(screen.getByRole("listbox", { name: "Organization" })).toBeDefined();
});

test("a click takes a line, and leaving the field closes the list", async () => {
  const { user, field, pick } = setUp();
  await user.click(field);
  await user.keyboard("cor");
  await user.click(screen.getByText("Corner Books"));
  expect(pick.mock.calls).toEqual([[2]]);
  await user.keyboard("x");
  expect(screen.getByRole("listbox")).toBeDefined();
  await user.tab();
  expect(screen.queryByRole("listbox")).toBeNull();
});

test("a list that only warns takes nothing on Enter until an arrow goes in", async () => {
  const { user, field, pick } = setUp({ warning: "Already in People", isKnown: true });
  await user.click(field);
  await user.keyboard("cor{Enter}");
  expect(screen.getByText("Already in People")).toBeDefined();
  expect(pick).not.toHaveBeenCalled();
  await user.keyboard("{ArrowDown}{Enter}");
  expect(pick.mock.calls).toEqual([[1]]);
});
