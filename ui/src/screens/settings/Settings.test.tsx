import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { openApp } from "../../test/app";

afterEach(() => vi.unstubAllGlobals());

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const line = (name: string) => screen.getByRole("listitem", { name });

it("edits a circle where it stands, and Esc leaves it", async () => {
  const { user, store } = await openApp("/settings/circles");
  await user.click(await screen.findByRole("button", { name: "Edit Work" }));
  const name = screen.getByLabelText("Name");
  expect(document.activeElement).toBe(name);
  await user.clear(name);
  await user.type(name, "Clients");
  await user.click(screen.getByRole("radio", { name: "rose" }));
  await user.clear(screen.getByLabelText("Contact every"));
  await user.type(screen.getByLabelText("Contact every"), "21{Enter}");
  expect(screen.queryByRole("form")).toBeNull();
  const circles = () => store.read("list_circles", {}).data?.circles ?? [];
  expect(circles()[0]).toMatchObject({ name: "Clients", colour: "rose", every: 21 });
  expect(document.activeElement).toBe(button("Edit Clients"));

  await user.click(button("Edit Clients"));
  await user.type(screen.getByLabelText("Name"), " and more{Escape}");
  expect(circles()[0]?.name).toBe("Clients");
});

it("adds a circle with no rhythm, and says what is wrong with one", async () => {
  const { user, store } = await openApp("/settings/circles");
  await user.click(await screen.findByRole("button", { name: "Add a circle" }));
  await user.type(screen.getByLabelText("Name"), "Neighbours");
  await user.clear(screen.getByLabelText("Contact every"));
  await user.click(button("Add"));
  expect(screen.getByRole("alert").textContent).toBe("Say how many days, or choose no rhythm.");
  await user.click(screen.getByRole("checkbox", { name: "No rhythm" }));
  await user.click(button("Add"));
  const added = store.read("list_circles", {}).data?.circles.at(-1);
  expect(added).toMatchObject({ name: "Neighbours", rhythm: "no rhythm" });
});

it("asks once before it deletes a circle", async () => {
  const { user, store } = await openApp("/settings/circles");
  const count = store.read("list_circles", {}).data?.circles.length ?? 0;
  await user.click(await screen.findByRole("button", { name: "Edit Garden" }));
  await user.click(button("Delete the circle"));
  const dialog = within(screen.getByRole("dialog", { name: "Delete Garden?" }));
  dialog.getByText("Its rhythm goes with it.");
  dialog.getByText("Its people stay, with their conversations and promises.");
  await user.click(dialog.getByRole("button", { name: "Delete" }));
  expect(store.read("list_circles", {}).data?.circles).toHaveLength(count - 1);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("changes what an agent may do, pauses it and removes it", async () => {
  const { user } = await openApp("/settings/agents");
  await screen.findByRole("listitem", { name: "Notes" });
  await user.selectOptions(screen.getByLabelText("What Notes may do"), "Reads only");
  expect(screen.getByText("Notes only reads now.")).toBeDefined();
  await user.click(button("Pause Notes"));
  expect(within(line("Notes")).getByText(/^paused/)).toBeDefined();
  await user.click(button("Resume Notes"));
  await user.click(button("Remove Notes"));
  const dialog = within(screen.getByRole("dialog", { name: "Remove Notes?" }));
  dialog.getByText("Its key stops working for good.");
  dialog.getByText("What it recorded stays, with its name.");
  await user.click(dialog.getByRole("button", { name: "Remove" }));
  expect(screen.queryByRole("listitem", { name: "Notes" })).toBeNull();
});

it("shows the key of a new agent once", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ program: "/opt/circles", backups: {} }));
  const { user } = await openApp("/settings/agents");
  await user.click(await screen.findByRole("button", { name: "Add an agent" }));
  await user.type(screen.getByLabelText("Name"), "Phone assistant");
  await user.click(button("Add"));
  const key = await screen.findByLabelText("Its key");
  expect(key.textContent).toBe("a-key-of-the-sample");
  await screen.findByText("/opt/circles mcp");
  await user.click(button("Copy: Its key"));
  expect(await navigator.clipboard.readText()).toBe("a-key-of-the-sample");
  await user.click(button("Done"));
  expect(line("Phone assistant")).toBeDefined();
  expect(document.body.textContent).not.toContain("a-key-of-the-sample");
});

it("makes a copy now, and says when it cannot", async () => {
  const backups = (text: string) => ({ text, trouble: null, folder: "", copies: [] });
  let isThere = true;
  vi.stubGlobal("fetch", async (_: string, { method }: RequestInit) => {
    if (method === "GET") return Response.json({ backups: backups("None yet.") });
    if (!isThere) return Response.json({ code: "internal", message: "No room." }, { status: 500 });
    return Response.json(backups("Last one today 14:30."));
  });
  const { user } = await openApp("/settings/data");
  await screen.findByText("None yet.");
  await user.click(button("Back up now"));
  await screen.findByText("Last one today 14:30.");
  isThere = false;
  await user.click(button("Back up now"));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("No room."));
  expect(screen.getByRole("link", { name: "Export" }).getAttribute("href")).toBe(
    "/v1/admin/export",
  );
});
