import { fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { test } from "vitest";
import { fitting, MANY, type SamplePerson } from "../gallery/sample";
import { medianOf, withinBudget } from "../test/budget";
import { draw } from "../test/page";
import { SidePanel } from "./Form";
import { Line, LineLink } from "./Line";
import { TextArea } from "./TextField";
import { PeopleField } from "./TokensField";
import { VirtualList } from "./VirtualList";

const KEYSTROKE = 16;
const keyOf = (person: SamplePerson) => person.id;
const line = (person: SamplePerson) => (
  <Line look="cell">
    <LineLink to="/people">{person.name}</LineLink>
  </Line>
);

/** Types a word again and again, a letter at a time. */
const typing = (field: HTMLElement, word: string) =>
  Array.from({ length: 48 }, (_, at) => () => {
    fireEvent.change(field, { target: { value: word.slice(0, (at % word.length) + 1) } });
  });

test("a keystroke in a form", () => {
  function Form() {
    const [said, setSaid] = useState("");
    const [typed, setTyped] = useState("");
    return (
      <SidePanel title="Log a conversation" submit="Save" onClose={() => {}} onSubmit={() => {}}>
        <PeopleField
          label="With"
          tokens={MANY.slice(0, 3)}
          typed={typed}
          onType={setTyped}
          options={fitting(MANY, typed).slice(0, 8)}
          onAdd={() => {}}
          onRemove={() => {}}
          onNew={() => {}}
        />
        <TextArea label="What was said" value={said} onChange={setSaid} />
      </SidePanel>
    );
  }
  draw(<Form />);
  const area = screen.getByRole("textbox", { name: "What was said" });
  withinBudget("A letter in a text area", KEYSTROKE, () => medianOf(typing(area, "a long line")));
  const people = screen.getByRole("combobox", { name: "With" });
  withinBudget("A letter in a field that suggests, over 2 000 people", KEYSTROKE, () =>
    medianOf(typing(people, "nora bl")),
  );
});

test("a letter in the filter of a list of 2 000 people", () => {
  function People() {
    const [typed, setTyped] = useState("");
    return (
      <>
        <input
          aria-label="Filter"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
        <VirtualList
          label="People"
          items={fitting(MANY, typed)}
          keyOf={keyOf}
          line={line}
          height={50}
          columns={3}
        />
      </>
    );
  }
  draw(<People />);
  withinBudget("A letter in the filter of 2 000 people", KEYSTROKE, () =>
    medianOf(typing(screen.getByRole("textbox", { name: "Filter" }), "nora bl")),
  );
});

test("a key in a list of 2 000 people", () => {
  draw(
    <VirtualList label="People" items={MANY} keyOf={keyOf} line={line} height={50} columns={3} />,
  );
  document.querySelector<HTMLElement>('[data-line-link][tabindex="0"]')?.focus();
  const keys = ["ArrowDown", "ArrowDown", "PageDown", "ArrowUp", "End", "Home"];
  withinBudget("A key in a list of 2 000 people", KEYSTROKE, () =>
    medianOf(
      Array.from({ length: 60 }, (_, at) => () => {
        const key = keys[at % keys.length] ?? "ArrowDown";
        fireEvent.keyDown(document.activeElement ?? document.body, { key });
      }),
    ),
  );
});
