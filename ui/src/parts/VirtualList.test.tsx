import { screen } from "@testing-library/react";
import fc from "fast-check";
import { expect, onTestFinished, test, vi } from "vitest";
import { draw } from "../test/page";
import { Line, LineLink } from "./Line";
import { rowAt, VirtualList } from "./VirtualList";

const ITEMS = Array.from({ length: 2000 }, (_, id) => ({ id, name: `Person ${id}` }));

// jsdom measures nothing: every line keeps the height it was said to have, and 800 px are in view.
function setUp(columns?: number, items = ITEMS) {
  return draw(
    <VirtualList
      label="People"
      items={items}
      keyOf={(item) => item.id}
      height={50}
      columns={columns}
      line={(item) => (
        <Line look="cell">
          <LineLink to={`/people/${item.id}`}>{item.name}</LineLink>
        </Line>
      )}
    />,
  );
}
const focused = () => document.activeElement?.textContent;

test("only the lines in view are drawn, and each says where it stands", () => {
  setUp();
  expect(screen.getByRole("list", { name: "People" }).style.height).toBe("100000px");
  const drawn = screen.getAllByRole("listitem");
  expect(drawn.length).toBeLessThan(30);
  expect(drawn[3]?.getAttribute("aria-posinset")).toBe("4");
  expect(drawn[3]?.getAttribute("aria-setsize")).toBe("2000");
  expect(drawn[3]?.style.top).toBe("150px");
});

test("a list that begins low in the window draws no more than what is in view", () => {
  // 800 px are in view, and the list begins at 500 of them.
  const place = vi.spyOn(HTMLUListElement.prototype, "getBoundingClientRect");
  onTestFinished(() => place.mockRestore());
  place.mockReturnValue(new DOMRect(0, 500, 638, 100_000));
  setUp();
  // 300 px of the list and the 240 to spare, in lines of 50.
  expect(screen.getAllByRole("listitem")).toHaveLength(11);
});

test("the keys reach lines that were not drawn", async () => {
  const { user, address } = setUp();
  await user.tab();
  expect(focused()).toBe("Person 0");
  await user.keyboard("{ArrowDown}{ArrowDown}{ArrowUp}");
  expect(focused()).toBe("Person 1");
  await user.keyboard("{PageDown}");
  expect(focused()).toBe("Person 15");
  await user.keyboard("{End}");
  expect(focused()).toBe("Person 1999");
  await user.keyboard("{PageUp}{Enter}");
  expect(address()).toBe("/people/1985");
  await user.keyboard("{Home}");
  expect(focused()).toBe("Person 0");
});

test("three to a line: Down keeps the column, Left and Right go to the next", async () => {
  const { user } = setUp(3);
  expect(screen.getByRole("list").style.height).toBe("33350px");
  await user.tab();
  await user.keyboard("{ArrowRight}{ArrowDown}");
  expect(focused()).toBe("Person 4");
  await user.keyboard("{ArrowLeft}");
  expect(focused()).toBe("Person 3");
  // The last line has two: the third column ends on the last of them.
  await user.keyboard("{End}{ArrowUp}{ArrowRight}{ArrowDown}");
  expect(focused()).toBe("Person 1999");
});

test("one line is in the tab order", () => {
  setUp();
  const stops = screen.getAllByRole("link").filter((link) => link.tabIndex === 0);
  expect(stops.map((link) => link.textContent)).toEqual(["Person 0"]);
});

test("a list with nothing in it draws nothing", () => {
  setUp(undefined, []);
  expect(screen.queryAllByRole("listitem")).toEqual([]);
});

test("rowAt finds the row that holds a height", () => {
  fc.assert(
    fc.property(
      fc.array(fc.integer({ min: 1, max: 90 }), { minLength: 1, maxLength: 60 }),
      fc.nat(6000),
      (heights, top) => {
        const tops = new Float64Array(heights.length + 1);
        heights.forEach((height, row) => {
          tops[row + 1] = (tops[row] ?? 0) + height;
        });
        const row = rowAt(tops, top);
        expect(tops[row]).toBeLessThanOrEqual(top);
        if (row < heights.length - 1) expect(tops[row + 1]).toBeGreaterThan(top);
      },
    ),
  );
});
