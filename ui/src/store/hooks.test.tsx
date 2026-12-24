import { act, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { drawOn, openApp } from "../test/app";
import { useConnection, useDay, useOpened, usePreview, useRead, useToday, useWrite } from ".";

const text = (label: string) => screen.getByLabelText(label).textContent;

function Lea() {
  const { data, problem } = useRead("get_person", { person: "Lea Petit" });
  const run = useWrite();
  return (
    <>
      <output aria-label="City">{data?.city ?? problem?.message}</output>
      <button
        type="button"
        onClick={() => run("edit_person", { person: "Lea Petit", city: "Mons" })}
      >
        Move
      </button>
      <button type="button" onClick={() => run("edit_person", { person: "Nobody", city: "Mons" })}>
        Fail
      </button>
    </>
  );
}

test("a write shows before the server has answered, and its answer changes nothing", async () => {
  const { user, store } = await drawOn(<Lea />);
  const { version } = store.status();
  const versions: number[] = [];
  store.subscribe(() => versions.push(store.status().version));
  await user.click(screen.getByRole("button", { name: "Move" }));
  // The first time anything was told, the server had not answered.
  expect(versions[0]).toBe(version);
  expect(text("City")).toBe("Mons");
  await vi.waitFor(() => expect(store.waiting()).toBe(0));
  expect(store.status().version).toBe(version + 1);
  expect(text("City")).toBe("Mons");
  expect(store.notice()?.message).toBe("Edited Lea Petit.");
});

test("what is refused says why, and a notice that was closed stays closed", async () => {
  const { user, store } = await drawOn(<Lea />);
  await user.click(screen.getByRole("button", { name: "Fail" }));
  expect(store.notice()).toMatchObject({ refused: true });
  expect(text("City")).toBe("Ghent");
  await act(async () => {
    const { answer } = store.run("edit_person", { person: "Lea Petit", city: "Mons" });
    store.dismissNotice();
    await answer;
  });
  expect(store.notice()).toBeUndefined();
});

test("the page does not go away while a write waits", async () => {
  const { user, store } = await drawOn(<Lea />);
  const goes = () => window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
  expect(goes()).toBe(true);
  await user.click(screen.getByRole("button", { name: "Move" }));
  store.run("edit_person", { person: "Lea Petit", city: "Namur" });
  expect(goes()).toBe(false);
  await vi.waitFor(() => expect(store.waiting()).toBe(0));
  expect(goes()).toBe(true);
});

test("what an agent records comes by itself", async () => {
  const { server } = await drawOn(<Lea />);
  act(() => {
    server.elsewhere({ name: "edit_person", input: { person: "Lea Petit", city: "Liège" } });
  });
  expect(text("City")).toBe("Liège");
});

function Form() {
  const [on, setOn] = useState(useToday());
  const [person, setPerson] = useState("");
  const input = { with: [person], how: "call" as const, on };
  const { result, problem } = usePreview("log_conversation", person ? input : undefined);
  const [next] = result?.next_contacts ?? [];
  return (
    <>
      <input aria-label="Who" value={person} onChange={(event) => setPerson(event.target.value)} />
      <input aria-label="On" value={on} onChange={(event) => setOn(event.target.value)} />
      <output aria-label="Day">{useDay(on, "10:00")}</output>
      <output aria-label="Next">
        {problem?.message ?? (next && `${next.text}, ${next.rhythm.from}`)}
      </output>
    </>
  );
}

test("a form says what it would do, and changes nothing", async () => {
  const { user, store } = await drawOn(<Form />);
  const { turn } = store.status();
  expect(text("Day")).toBe("Today · 10:00");
  expect(text("Next")).toBe("");
  await user.type(screen.getByLabelText("Who"), "Paul Stern");
  expect(text("Next")).toBe("21 Jan, from Work");
  await user.clear(screen.getByLabelText("On"));
  expect(text("Day")).toBe("");
  await user.type(screen.getByLabelText("On"), "2026-12-24");
  expect(text("Day")).toBe("Thu 24 Dec · 10:00");
  expect(store.status().turn).toBe(turn);
  expect(store.waiting()).toBe(0);
});

function Opened() {
  const seen = useOpened();
  const { connected, waiting } = useConnection();
  return <output aria-label="Opened">{`${seen.writes} ${connected} ${waiting}`}</output>;
}

test("a form remembers what had been seen when it was opened", async () => {
  const { store } = await drawOn(<Opened />);
  await act(async () => {
    await store.run("add_circle", { name: "Choir" }).answer;
  });
  expect(text("Opened")).toBe("0 true 0");
});

test("the frame shows the count, the circles and the notice, and Today the people to contact", async () => {
  const { user, store, server } = await openApp("/");
  const { counts, day } = store.read("get_today", {}).data ?? {};
  expect(counts?.beside_today).toBeGreaterThan(1);
  expect(screen.getByRole("link", { name: `Today ${counts?.beside_today}` })).toBeDefined();
  expect(screen.getByText(day ?? "")).toBeDefined();
  const figures = document.querySelector(".page-header-figures")?.textContent;
  expect(figures).toContain(`${counts?.to_contact} to contact`);
  act(() => {
    store.run("add_circle", { name: "Choir", every: 7 });
  });
  expect(screen.getByRole("link", { name: "Choir 7 days" })).toBeDefined();
  expect(screen.getByRole("status").textContent).toBe("Added Choir, every 7 days. ");
  await user.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.getByRole("status").textContent).toBe("");
  // What an agent does is no notice: it waits on Today to be checked.
  act(() => {
    server.elsewhere({ name: "add_circle", input: { name: "Theatre" } });
  });
  expect(screen.getByRole("link", { name: "Theatre no rhythm" })).toBeDefined();
  expect(screen.getByRole("status").textContent).toBe("");
});
