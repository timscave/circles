import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { CircleName } from "./CircleName";
import { ICONS, Icon } from "./Icon";
import { OrganizationMark } from "./OrganizationMark";
import { Initials, PeopleLine, Person } from "./Person";
import { Ring, type RingState } from "./Ring";
import { ThreadTag } from "./ThreadTag";

const circles = (ring: RingState) => {
  const { container } = render(<Ring ring={ring} size={50} />);
  return [...container.querySelectorAll("circle")];
};

test("a ring fills with the share of the rhythm that is gone", () => {
  const [track, gone] = circles({ state: "ahead", share: 0.25 });
  expect(track?.getAttribute("stroke")).toBe("var(--ring-track)");
  expect(gone?.getAttribute("stroke")).toBe("var(--ink)");
  const [drawn, around] = (gone?.getAttribute("stroke-dasharray") ?? "").split(" ").map(Number);
  // The middle of a line of 3.5 in a ring of 50.
  expect(around).toBeCloseTo(2 * Math.PI * 23.25, 1);
  expect((drawn ?? 0) / (around ?? 1)).toBeCloseTo(0.25, 3);
});

test("a ring is whole and blue today, and rust when late", () => {
  const today = circles({ state: "today", share: 1 });
  expect(today.map((circle) => circle.getAttribute("stroke"))).toEqual(["var(--blue)"]);
  const late = circles({ state: "late", share: 0.1 });
  expect(late.map((circle) => circle.getAttribute("stroke"))).toEqual([
    "var(--ring-late)",
    "var(--late)",
  ]);
});

test("a ring with nothing gone has no dot at the top, and never goes past a whole one", () => {
  expect(circles({ state: "ahead", share: 0 })).toHaveLength(1);
  const [, over] = circles({ state: "late", share: 3 });
  const [drawn, around] = (over?.getAttribute("stroke-dasharray") ?? "").split(" ");
  expect(drawn).toBe(around);
});

test("someone with no rhythm has larger initials and no ring", () => {
  const { container, rerender } = render(
    <Person initials="LP" colour="blue" ring={{ state: "ahead", share: 0.5 }} size={36} />,
  );
  expect(container.querySelector("svg")).not.toBeNull();
  expect(container.querySelector(".initials-26")?.textContent).toBe("LP");
  rerender(<Person initials="LP" colour={null} ring={null} size={36} />);
  expect(container.querySelector("svg")).toBeNull();
  expect(container.querySelector(".initials-30")?.hasAttribute("data-colour")).toBe(false);
});

test("the marks say nothing to a screen reader: the name is beside them", () => {
  render(
    <>
      <Person initials="LP" colour="blue" ring={{ state: "today", share: 1 }} size={50} />
      <Initials initials="AM" colour="violet" size={24} square />
      <OrganizationMark initials="CB" />
      {ICONS.map((name) => (
        <Icon key={name} name={name} />
      ))}
    </>,
  );
  expect(screen.queryAllByRole("img")).toEqual([]);
  for (const words of ["LP", "AM", "CB"]) {
    expect(screen.getByText(words).closest("[aria-hidden=true]")).not.toBeNull();
  }
});

test("people, a circle and a thread stand by their names", () => {
  render(
    <>
      <PeopleLine
        people={[
          { id: 1, initials: "LP", colour: "blue" },
          { id: 2, initials: "TW", colour: null },
        ]}
      >
        Lea and Tom
      </PeopleLine>
      <CircleName colour="teal" name="Workshop" />
      <ThreadTag>Spring concert</ThreadTag>
    </>,
  );
  expect(screen.getByText("Lea and Tom").parentElement?.textContent).toBe("LPTWLea and Tom");
  expect(screen.getByText("Workshop").querySelector("[data-colour=teal]")).not.toBeNull();
  expect(screen.getByText("Spring concert")).toBeDefined();
});
