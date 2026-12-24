import { screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { PartOf, With } from "../gallery/Fields";
import { CIRCLES } from "../gallery/sample";
import { draw } from "../test/page";
import { CirclesField, PeopleField } from "./TokensField";

const inside = () =>
  screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"));

test("type to find, Enter to put in, Backspace to take out the last", async () => {
  const { user } = draw(<With />);
  const field = screen.getByRole<HTMLInputElement>("combobox", { name: "With" });
  await user.click(field);
  await user.keyboard("nor{Enter}");
  expect(inside()).toEqual(["Remove Lea Petit", "Remove Nora Blum"]);
  expect(field.value).toBe("");
  await user.keyboard("x{Backspace}");
  expect(inside()).toHaveLength(2);
  await user.keyboard("{Backspace}");
  expect(inside()).toEqual(["Remove Lea Petit"]);
});

test("who is in the field is not offered again", async () => {
  const { user } = draw(<With />);
  await user.click(screen.getByRole("combobox", { name: "With" }));
  await user.keyboard("lea");
  expect(screen.getAllByRole("option").map((line) => line.textContent)).toEqual([
    "+ Add lea as a person",
  ]);
});

test("an unknown name can be added", async () => {
  const add = vi.fn();
  const type = vi.fn();
  const { user } = draw(
    <PeopleField
      label="With"
      tokens={[]}
      typed="Rosa Klein"
      onType={type}
      options={[]}
      onAdd={() => {}}
      onRemove={() => {}}
      onNew={add}
    />,
  );
  await user.click(screen.getByRole("combobox", { name: "With" }));
  expect(screen.getByRole("option", { name: "+ Add Rosa Klein as a person" })).toBeDefined();
  await user.keyboard("{Enter}");
  expect(add.mock.calls).toEqual([["Rosa Klein"]]);
  expect(type.mock.calls).toEqual([[""]]);
});

test("a full field has no room to type, and has it again once its token is out", async () => {
  const { user } = draw(<PartOf />);
  expect(screen.queryByRole("combobox")).toBeNull();
  await user.tab();
  await user.keyboard("{Enter}");
  const field = await screen.findByRole("combobox", { name: /^Part of ?optional$/ });
  await waitFor(() => expect(document.activeElement).toBe(field));
});

test("the circles of someone, each with its square", async () => {
  const add = vi.fn();
  const { user } = draw(
    <CirclesField
      label="Circles"
      tokens={CIRCLES.slice(0, 1)}
      typed=""
      onType={() => {}}
      options={CIRCLES.slice(1)}
      onAdd={add}
      onRemove={() => {}}
    />,
  );
  await user.click(screen.getByRole("combobox", { name: "Circles" }));
  const [first] = screen.getAllByRole("option");
  expect(first?.querySelector("[data-colour=teal]")).not.toBeNull();
  await user.click(screen.getByText("Music"));
  expect(add.mock.calls).toEqual([[3]]);
});
