import { screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { draw } from "../test/page";
import { Breadcrumb } from "./Breadcrumb";
import { Button } from "./Button";
import { Card, CardDates, CardHead, Facts } from "./Card";
import { EmptyState } from "./EmptyState";
import { PageHeader } from "./PageHeader";
import { Section } from "./Section";
import { Tabs } from "./Tabs";

test("the header of a screen", () => {
  draw(
    <PageHeader
      title="Today"
      note="Tue 22 Dec"
      figures={[
        { count: 1, words: "to meet" },
        { count: 2, words: "to contact" },
      ]}
    >
      <Button look="main">Add</Button>
    </PageHeader>,
  );
  const header = screen.getByRole("banner");
  expect(within(header).getByRole("heading", { level: 1, name: "Today" })).toBeDefined();
  expect(within(header).getByText("Tue 22 Dec")).toBeDefined();
  expect(header.querySelector("p")?.textContent).toBe("1 to meet2 to contact");
  expect(within(header).getByRole("button", { name: "Add" })).toBeDefined();
});

test("a section is a region named by its title and its count", () => {
  draw(
    <Section title="You promised" count={0} action={<Button small>Kept</Button>}>
      <p>Nothing</p>
    </Section>,
  );
  const section = screen.getByRole("region", { name: /^You promised ?0$/ });
  expect(within(section).getByRole("heading", { level: 2 })).toBeDefined();
  expect(within(section).getByRole("button", { name: "Kept" })).toBeDefined();
});

test("a breadcrumb leads up, and says which page this is", async () => {
  const { user, address } = draw(
    <Breadcrumb
      trail={[
        { name: "People", to: "/people" },
        { name: "Music", to: "/people?c=3" },
        { name: "Lea" },
      ]}
    />,
  );
  const trail = screen.getByRole("navigation", { name: "Where you are" });
  expect(within(trail).getAllByRole("link")).toHaveLength(2);
  expect(screen.getByText("Lea").getAttribute("aria-current")).toBe("page");
  await user.tab();
  await user.keyboard("{Enter}");
  expect(address()).toBe("/people");
});

test("tabs are links, and the open one says so", async () => {
  const { user, address } = draw(
    <Tabs
      label="About Lea Petit"
      current="/people/1"
      tabs={[
        { name: "Conversations", count: 12, to: "/people/1" },
        { name: "Profile", to: "/people/1?tab=profile" },
      ]}
    />,
  );
  const open = screen.getByRole("link", { name: /^Conversations ?12$/ });
  expect(open.getAttribute("aria-current")).toBe("page");
  const other = screen.getByRole("link", { name: "Profile" });
  expect(other.getAttribute("aria-current")).toBeNull();
  await user.tab();
  await user.tab();
  expect(document.activeElement).toBe(other);
  await user.keyboard("{Enter}");
  expect(address()).toBe("/people/1?tab=profile");
});

test("a card reads as its name, its dates and its facts", () => {
  draw(
    <Card label="Lea Petit">
      <CardHead mark={null} name="Lea Petit">
        Baker
      </CardHead>
      <CardDates
        dates={[
          {
            label: "Next contact",
            value: "Thu 24 Dec",
            detail: "10:00",
            note: "Tasting, with Tom",
          },
          { label: "Rhythm", value: "Every 30 days", action: <Button small>Change</Button> },
        ]}
      />
      <Facts facts={[{ label: "City", value: "Ghent" }]} />
    </Card>,
  );
  const card = screen.getByRole("complementary", { name: "Lea Petit" });
  expect(within(card).getByRole("heading", { level: 1, name: "Lea Petit" })).toBeDefined();
  expect(
    within(card)
      .getAllByRole("term")
      .map((term) => term.textContent),
  ).toEqual(["Next contact", "Rhythm", "City"]);
  expect(
    within(card)
      .getAllByRole("definition")
      .map((what) => what.textContent),
  ).toEqual(["Thu 24 Dec 10:00Tasting, with Tom", "Every 30 daysChange", "Ghent"]);
});

test("an empty screen says what is missing and how to start", () => {
  draw(
    <EmptyState title="You know nobody here yet." action={<Button>Add a person</Button>}>
      People you add show here.
    </EmptyState>,
  );
  expect(screen.getByText("You know nobody here yet.")).toBeDefined();
  expect(screen.getByText("People you add show here.")).toBeDefined();
  expect(screen.getByRole("button", { name: "Add a person" })).toBeDefined();
});
