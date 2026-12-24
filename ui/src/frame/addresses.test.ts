import { expect, test } from "vitest";
import { isAt } from "./addresses";

test("a page is under its screen, and only under that one", () => {
  expect(isAt("/people/7", "/people")).toBe(true);
  expect(isAt("/peoples", "/people")).toBe(false);
  expect(isAt("/people", "/")).toBe(false);
  expect(isAt("/", "/")).toBe(true);
});
