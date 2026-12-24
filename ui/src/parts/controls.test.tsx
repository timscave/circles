import { screen } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { draw } from "../test/page";
import { Button, IconButton, LinkButton, TextLink } from "./Button";
import { Checkbox, PromiseBox } from "./Checkbox";
import { Segmented, ToggleField } from "./Segmented";
import { Select, SortMenu } from "./Select";
import { FilterField, TextArea, TextField } from "./TextField";

test("buttons and links are reached with Tab and pressed with Enter", async () => {
  const press = vi.fn();
  const { user, address } = draw(
    <>
      <Button look="main" icon="plus" onClick={() => press("add")}>
        Add a person
      </Button>
      <Button disabled onClick={() => press("never")}>
        Save
      </Button>
      <IconButton icon="close" label="Close" onClick={() => press("close")} />
      <LinkButton to="/people">People</LinkButton>
      <TextLink to="/threads">Threads</TextLink>
    </>,
  );
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Add a person" }));
  await user.keyboard("{Enter}");
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
  await user.keyboard(" ");
  expect(press.mock.calls).toEqual([["add"], ["close"]]);
  await user.tab();
  await user.keyboard("{Enter}");
  expect(address()).toBe("/people");
  await user.tab();
  await user.keyboard("{Enter}");
  expect(address()).toBe("/threads");
});

test("a button in a form does not send it", () => {
  draw(<Button>Cancel</Button>);
  expect(screen.getByRole("button").getAttribute("type")).toBe("button");
});

test("Space keeps a promise and opens it again", async () => {
  function Kept() {
    const [isKept, setKept] = useState(false);
    return (
      <PromiseBox label="Send the seed list" state={isKept ? "kept" : "open"} onChange={setKept} />
    );
  }
  const { user } = draw(<Kept />);
  const box = screen.getByRole<HTMLInputElement>("checkbox", { name: "Send the seed list" });
  await user.tab();
  await user.keyboard(" ");
  expect(box.checked).toBe(true);
  await user.keyboard(" ");
  expect(box.checked).toBe(false);
});

test("a promise that was let go says so, and its box does nothing", async () => {
  const { user } = draw(<PromiseBox label="Read the first draft" state="let go" />);
  const box = screen.getByRole<HTMLInputElement>("checkbox", {
    name: "Read the first draft, let go",
  });
  await user.click(box);
  expect(box.checked).toBe(false);
  expect(box.disabled).toBe(true);
});

test("the words of a checkbox tick it too", async () => {
  const change = vi.fn();
  const { user } = draw(
    <Checkbox label="No rhythm" detail="you · by 24 Dec" checked={false} onChange={change} />,
  );
  await user.click(screen.getByText("No rhythm"));
  expect(change).toHaveBeenCalledWith(true);
});

const WAYS = [
  { id: "call", name: "Call" },
  { id: "person", name: "In person" },
  { id: "email", name: "Email" },
] as const;
type Way = (typeof WAYS)[number]["id"];

test("one of a few: Tab goes to the chosen one, and clicking chooses", async () => {
  function How() {
    const [how, setHow] = useState<Way>("person");
    return <ToggleField label="How" options={WAYS} value={how} onChange={setHow} />;
  }
  const { user } = draw(<How />);
  expect(screen.getByRole("radiogroup", { name: "How" })).toBeDefined();
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole("radio", { name: "In person" }));
  await user.keyboard("{ArrowRight}");
  expect(screen.getByRole<HTMLInputElement>("radio", { name: "Email" }).checked).toBe(true);
  await user.click(screen.getByText("Call"));
  expect(screen.getByRole<HTMLInputElement>("radio", { name: "Call" }).checked).toBe(true);
});

test("the segments of a header carry their counts", () => {
  draw(
    <Segmented
      label="Promises"
      value="open"
      onChange={() => {}}
      options={[
        { id: "open", name: "Open", count: 12 },
        { id: "kept", name: "Kept" },
      ]}
    />,
  );
  expect(screen.getByRole("radio", { name: /^Open ?12$/ })).toBeDefined();
  expect(screen.getByRole("radio", { name: "Kept" })).toBeDefined();
});

test("a list to choose from, in a form and in a header", async () => {
  const change = vi.fn();
  const { user } = draw(
    <>
      <Select label="Best channel" options={WAYS} value="call" onChange={change} />
      <SortMenu options={WAYS} value="call" onChange={change} />
    </>,
  );
  await user.selectOptions(screen.getByRole("combobox", { name: "Best channel" }), "Email");
  await user.selectOptions(screen.getByRole("combobox", { name: "Sort" }), "In person");
  expect(change.mock.calls).toEqual([["email"], ["person"]]);
});

test("a text field has its label, and its error is read with it", async () => {
  function Name() {
    const [name, setName] = useState("");
    const error = name === "" ? undefined : "This name is taken.";
    return <TextField label="Name" optional value={name} onChange={setName} error={error} />;
  }
  const { user } = draw(<Name />);
  const field = screen.getByRole<HTMLInputElement>("textbox", { name: /^Name ?optional$/ });
  expect(field.getAttribute("aria-invalid")).toBeNull();
  await user.tab();
  await user.keyboard("Lea");
  expect(field.value).toBe("Lea");
  expect(field.getAttribute("aria-invalid")).toBe("true");
  const described = document.getElementById(field.getAttribute("aria-describedby") ?? "");
  expect(described?.textContent).toBe("This name is taken.");
});

test("Enter makes a new line in a text area", async () => {
  const change = vi.fn();
  const { user } = draw(<TextArea label="What was said" value="" onChange={change} lines={2} />);
  const area = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "What was said" });
  expect(area.rows).toBe(2);
  await user.click(area);
  await user.keyboard("{Enter}");
  expect(change).toHaveBeenCalledWith("\n");
});

test("Esc empties the filter, and is left to the page when it is empty", async () => {
  const seen = vi.fn();
  function Filter() {
    const [text, setText] = useState("");
    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: it listens as the page does
      <div onKeyDown={(event) => event.key === "Escape" && seen(event.defaultPrevented)}>
        <FilterField label="Filter by name or city" value={text} onChange={setText} />
      </div>
    );
  }
  const { user } = draw(<Filter />);
  const field = screen.getByRole<HTMLInputElement>("searchbox", { name: "Filter by name or city" });
  await user.click(field);
  await user.keyboard("ghe{Escape}");
  expect(field.value).toBe("");
  await user.keyboard("{Escape}");
  expect(seen.mock.calls).toEqual([[true], [false]]);
});
