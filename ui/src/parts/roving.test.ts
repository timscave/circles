import fc from "fast-check";
import { expect, test } from "vitest";
import { isPlain, moveBy } from "./roving";

const place = fc
  .record({ count: fc.integer({ min: 1, max: 200 }), columns: fc.integer({ min: 1, max: 5 }) })
  .chain((grid) => fc.record({ at: fc.nat(grid.count - 1), grid: fc.constant(grid) }));
const KEYS = ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"];

test("a key never leaves the list", () => {
  fc.assert(
    fc.property(place, fc.constantFrom(...KEYS), ({ at, grid }, key) => {
      const to = moveBy(key, at, grid.count, grid.columns);
      if (to !== undefined) expect(to >= 0 && to < grid.count).toBe(true);
    }),
  );
});

test("Down goes one row down, and Up comes back where the row is full", () => {
  fc.assert(
    fc.property(place, ({ at, grid: { count, columns } }) => {
      const down = moveBy("ArrowDown", at, count, columns) as number;
      const rowsDown = Math.floor(down / columns) - Math.floor(at / columns);
      expect(rowsDown).toBe(at + columns < count || rowsDown === 1 ? 1 : 0);
      if (down - at === columns) expect(moveBy("ArrowUp", down, count, columns)).toBe(at);
    }),
  );
});

test("Down again and again reaches the last row", () => {
  fc.assert(
    fc.property(place, ({ at, grid: { count, columns } }) => {
      let now = at;
      for (let step = 0; step < count; step += 1) {
        now = moveBy("ArrowDown", now, count, columns) as number;
      }
      expect(Math.floor(now / columns)).toBe(Math.floor((count - 1) / columns));
    }),
  );
});

test("Left and Right are for a grid, and other keys for others", () => {
  expect(moveBy("ArrowRight", 0, 9)).toBeUndefined();
  expect(moveBy("ArrowRight", 0, 9, 3)).toBe(1);
  expect(moveBy("ArrowLeft", 0, 9, 3)).toBe(0);
  expect(moveBy("Enter", 0, 9)).toBeUndefined();
  expect(moveBy("End", 0, 0)).toBeUndefined();
});

test("a key with Ctrl, Alt or the system key is a shortcut", () => {
  const none = { ctrlKey: false, altKey: false, metaKey: false };
  expect(isPlain(none)).toBe(true);
  expect(isPlain({ ...none, altKey: true })).toBe(false);
  expect(isPlain({ ...none, ctrlKey: true })).toBe(false);
});
