import fc from "fast-check";
import { expect, it } from "vitest";
import { shared } from "./Answers";

it("keeps the records that did not change, wherever they moved to", () => {
  const before = { total: 3, lines: [{ id: 1, who: { name: "Lea" } }, { id: 2 }, { id: 3 }] };
  const next = { total: 2, lines: [{ id: 3 }, { id: 1, who: { name: "Lea" } }] };
  const { lines } = shared(before, next) as typeof before;
  expect(lines[0]).toBe(before.lines[2]);
  expect(lines[1]).toBe(before.lines[0]);
  expect(shared(before, structuredClone(before))).toBe(before);
});

it("says what the new answer says, whatever the old one was", () => {
  const record = fc.record({ id: fc.nat(4), what: fc.jsonValue() }, { requiredKeys: [] });
  const answer = fc.oneof(fc.jsonValue(), fc.array(record), fc.record({ lines: fc.array(record) }));
  fc.assert(
    fc.property(answer, answer, (before, next) => {
      const text = JSON.stringify(next);
      expect(JSON.stringify(shared(before, JSON.parse(text)))).toHaveLength(text.length);
      expect(shared(before, JSON.parse(text))).toEqual(JSON.parse(text));
    }),
  );
});
