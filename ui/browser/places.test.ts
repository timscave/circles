import { expect, test } from "vitest";
import { nameOf, PLACES } from "../src/test/places";
import { openPlace, shared, withChromium } from "./chromium";
import { walk } from "./walk";

const open = withChromium();

for (const book of ["known", "empty"] as const) {
  test(`nothing is in the way in any place with the ${book} address book`, async () => {
    const all = await shared(
      PLACES[book],
      () => open(book),
      async (page, place) => {
        try {
          await openPlace(page, place);
          // As a text: the module is the page's, and not this file's.
          const found = await page.evaluate<string[]>(
            'import("/src/test/findings.ts").then((of) => of.findings({ drawn: true }))',
          );
          return [...found, ...(await walk(page))].map((one) => `${nameOf(place)}: ${one}`);
        } catch (error) {
          return [`${nameOf(place)}: ${error}`];
        }
      },
    );
    expect(all).toEqual([]);
  });
}
