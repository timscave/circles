import { act, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { openApp } from "./app";
import { findings } from "./findings";
import { nameOf, PLACES } from "./places";

/** What a person would press: over the page when something is open there. */
function control(name: string): HTMLElement {
  const dialogs = document.querySelectorAll<HTMLElement>("dialog[open]");
  const top = within([...dialogs].at(-1) ?? screen.getByRole("main"));
  const [found] = ["button", "link", "radio"].flatMap((role) => top.queryAllByRole(role, { name }));
  if (!found) throw new Error(`nothing is called “${name}”`);
  return found;
}

for (const book of ["known", "empty"] as const) {
  test.each(PLACES[book].map((place) => [nameOf(place), place] as const))(
    `nothing is in the way with the ${book} address book: %s`,
    async (_, { at, press = [], type }) => {
      const { user } = await openApp(at, { book });
      for (const name of press) await user.click(control(name));
      if (type) await user.keyboard(type);
      expect(await act(() => findings())).toEqual([]);
    },
  );
}
