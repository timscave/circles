import { act, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openApp } from "../../test/app";

type Options = Parameters<typeof openApp>[1];

/** The page of an organization of the known address book. */
async function openOrganization(name: string, options?: Options) {
  const app = await openApp("/organizations", options);
  const organization = () => app.store.read("get_organization", { organization: name }).data;
  await act(() => app.router.navigate(`/organizations/${organization()?.id}`));
  await screen.findByRole("heading", { level: 1, name });
  return { ...app, organization };
}
const section = (name: RegExp) => within(screen.getByRole("region", { name }));
const linesOf = (name: string) =>
  within(screen.getByRole("list", { name }))
    .getAllByRole("listitem")
    .map((line) => line.textContent);
/** What stands beside a label of the card. */
const beside = (organization: string, label: string) =>
  within(screen.getByRole("complementary", { name: organization }))
    .getByText(label)
    .parentElement?.querySelector("dd")?.textContent;
const tab = (name: RegExp) =>
  within(screen.getByRole("navigation", { name: "Sections" })).getByRole("link", { name });

it("says who is there and who used to be, and what is open with them", async () => {
  await openOrganization("Hill School");
  expect(linesOf("People you know here")).toHaveLength(1);
  expect(linesOf("People you know here")[0]).toContain("Nora BlumHead of Music10 Dec");
  expect(linesOf("Used to be here")[0]).toContain(
    "Paul SternEditor, North PressMusic teacher here until June 2024.",
  );
  expect(beside("Hill School", "Last talked")).toBe("10 Dec with Nora");
  expect(beside("Hill School", "Next contact")).toBe("Tue 22 Dec Nora, 17:00");
  expect(beside("Hill School", "Thread")).toBe("The spring concert");
  expect(beside("Hill School", "Kind")).toBe("School");
});

it("keeps a promise, and changes what to keep in mind where it stands", async () => {
  const { user, organization } = await openOrganization("North Press");
  expect(linesOf("Promises")[0]).toContain("Send a price for the postersIvo promised");
  await user.click(screen.getByRole("checkbox", { name: "Send a price for the posters" }));
  section(/^Promises/).getByText("None open.");

  const note = "They print the programme every spring.";
  await user.click(screen.getByRole("button", { name: note }));
  const field = screen.getByRole("textbox", { name: "Keep in mind" });
  await user.type(field, " In red.{Control>}{Enter}{/Control}");
  expect(organization()?.keep_in_mind[0]?.text).toBe(`${note} In red.`);
});

it("lists the conversations with its people in a tab, and Back leaves the page", async () => {
  const { user, router, address } = await openOrganization("North Press");
  await user.click(tab(/^Conversations/));
  await screen.findByRole("list", { name: "Conversations" });
  const lines = linesOf("Conversations");
  expect(lines[0]).toContain("10 DecIn person");
  expect(lines[0]).toContain("Ivo");
  expect(address()).toContain("?tab=conversations");
  await user.click(tab(/^People/));
  expect(linesOf("People you know here")).toHaveLength(2);
  // A tab takes the place of the other in the history.
  await act(() => router.navigate(-1));
  expect(address()).toBe("/organizations");
});

it("writes the text about it, and what is good to know, line by line", async () => {
  const { user, organization } = await openOrganization("North Press");
  await user.click(tab(/^About North Press/));
  await user.click(await screen.findByRole("button", { name: "Add the text about them" }));
  await user.keyboard("A printer by the canal.{Control>}{Enter}{/Control}");
  section(/^About/).getByText("A printer by the canal.");

  await user.click(screen.getByRole("button", { name: "Add something good to know" }));
  await user.keyboard("Paper");
  await user.type(screen.getByRole("textbox", { name: "Good to know" }), "Only recycled.");
  await user.click(screen.getByRole("button", { name: "Save" }));
  const known = () => organization()?.good_to_know.map(({ label, text }) => `${label}: ${text}`);
  expect(known()).toEqual(["How they buy: Paul decides, Ivo signs.", "Paper: Only recycled."]);

  await user.click(screen.getByRole("button", { name: "Only recycled." }));
  const topic = screen.getByRole("textbox", { name: /^What it is about/ });
  await user.clear(topic);
  await user.type(topic, "Their paper{Control>}{Enter}{/Control}");
  expect(known()?.[1]).toBe("Their paper: Only recycled.");

  await user.click(screen.getByRole("button", { name: "Only recycled." }));
  await user.click(screen.getByRole("button", { name: "Remove" }));
  await user.click(screen.getByRole("button", { name: "Press again to remove it" }));
  expect(known()).toHaveLength(1);
});

it("edits its size, LinkedIn and address on the card", async () => {
  const { user } = await openOrganization("North Press");
  expect(beside("North Press", "Size")).toBe("About 40 people");
  await user.click(screen.getByRole("button", { name: "Edit details" }));
  await user.clear(screen.getByRole("textbox", { name: "Size" }));
  await user.type(screen.getByRole("textbox", { name: "Size" }), "About 50 people");
  await user.type(screen.getByRole("textbox", { name: "LinkedIn" }), "company/north-press");
  await user.keyboard("{Control>}{Enter}{/Control}");
  expect(beside("North Press", "Size")).toBe("About 50 people");
  expect(screen.getByRole("link", { name: "company/north-press" }).getAttribute("href")).toBe(
    "https://www.linkedin.com/company/north-press",
  );
  expect(document.activeElement?.textContent).toBe("Edit details");
});

it("starts a person and a conversation from it", async () => {
  const { organization, store } = await openOrganization("Corner Bakery");
  const main = within(screen.getByRole("main"));
  const leads = (name: string) => main.getByRole("link", { name }).getAttribute("href");
  expect(leads("Add a person")).toContain(`over.organization=${organization()?.id}`);
  const lea = store.read("get_person", { person: "Lea Petit" }).data;
  expect(leads("Log a conversation with Lea Petit")).toContain(`over.with=${lea?.id}`);
});

it("says why one is here where he knows nobody yet", async () => {
  const note = "Tom Weiss says they look for a luthier.";
  const { store } = await openOrganization("Old Mill", {
    more: [{ name: "add_organization", input: { name: "Old Mill", note } }],
  });
  screen.getByText("You know nobody here yet.");
  expect(beside("Old Mill", "Last talked")).toBe("Never");
  expect(beside("Old Mill", "Why it is here")).toBe(note);
  const tom = store.read("get_person", { person: "Tom Weiss" }).data;
  expect(screen.getByRole("link", { name: "Tom Weiss" }).getAttribute("href")).toBe(
    `/people/${tom?.id}`,
  );
});

it("says so when one is not there", async () => {
  await openApp("/organizations/999999");
  await screen.findByText("This organization is not in your address book.");
});
