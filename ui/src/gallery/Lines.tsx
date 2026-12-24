import { useState } from "react";
import { Button } from "../parts/Button";
import { PromiseBox } from "../parts/Checkbox";
import { Line, LineLink } from "../parts/Line";
import { List } from "../parts/List";
import { PeopleLine, Person } from "../parts/Person";
import { Section as Part } from "../parts/Section";
import { ThreadTag } from "../parts/ThreadTag";
import { VirtualList } from "../parts/VirtualList";
import { Section } from "./Section";
import { MANY, PEOPLE, type SamplePerson } from "./sample";

const PROMISES = [
  { id: 1, what: "Send the seed list", state: "open", when: "when you next talk" },
  { id: 2, what: "Lend the small saw", state: "open", when: "by 5 Jan" },
  { id: 3, what: "Return the score", state: "kept", when: "kept 18 Dec" },
  { id: 4, what: "Read the first draft", state: "let go", when: "let go 9 Dec" },
] as const;

function Promises() {
  const [kept, setKept] = useState<ReadonlySet<number>>(new Set());
  const keep = (id: number, on: boolean) => {
    const next = new Set(kept);
    if (on) next.add(id);
    else next.delete(id);
    setKept(next);
  };
  return (
    <Part title="You promised" count={PROMISES.length}>
      <List label="You promised">
        {PROMISES.map(({ id, what, state, when }) => (
          <Line
            key={id}
            lead={
              <PromiseBox
                label={what}
                state={kept.has(id) ? "kept" : state}
                onChange={state === "open" ? (on) => keep(id, on) : undefined}
              />
            }
            tail={<span className="mono gallery-small">{when}</span>}
            actions={
              state === "open" && (
                <>
                  <Button small>Change the date</Button>
                  <Button small>Let it go</Button>
                </>
              )
            }
          >
            <LineLink to="/gallery">
              <b className="gallery-promise">{what}</b>
            </LineLink>
            <PeopleLine people={PEOPLE.slice(id, id + 1)}>{PEOPLE[id]?.name}</PeopleLine>
          </Line>
        ))}
      </List>
    </Part>
  );
}

function ToContact() {
  return (
    <Part title="To contact">
      <List label="To contact">
        {PEOPLE.slice(1, 3).map((person) => (
          <Line
            key={person.id}
            look="page"
            lead={<Person {...person} size={50} />}
            tail={<b>{person.next}</b>}
            actions={
              <>
                <Button small look="main">
                  Log a conversation
                </Button>
                <Button small>Wait a week</Button>
              </>
            }
          >
            <p className="gallery-name-line">
              <LineLink to="/gallery">
                <b className="gallery-name">{person.name}</b>
              </LineLink>{" "}
              <ThreadTag>Spring concert</ThreadTag>
            </p>
            <p>
              The workshop moves in January. A longer line shows how the text wraps when there is
              more to say than fits beside the days on the right.
            </p>
            <p>You promised: send the seed list</p>
          </Line>
        ))}
      </List>
    </Part>
  );
}

const keyOf = (person: SamplePerson) => person.id;
const cell = (person: SamplePerson) => (
  <Line
    look="cell"
    lead={<Person {...person} size={36} />}
    tail={<span className="mono gallery-small">{person.next}</span>}
  >
    <LineLink to="/gallery">
      <b className="gallery-cell">{person.name}</b>
    </LineLink>
    <span className="gallery-small">{person.detail || "\u00a0"}</span>
  </Line>
);
const talk = (person: SamplePerson) => (
  <Line lead={<span className="mono gallery-small">24 Nov</span>}>
    <LineLink to="/gallery">{person.name}</LineLink>
    <p>{"One more line about the workshop. ".repeat((Number(person.id) % 5) + 1)}</p>
  </Line>
);

export function Lines() {
  return (
    <>
      <Section name="Lines, with buttons under the pointer" wide>
        <div className="gallery-columns">
          <ToContact />
          <Promises />
        </div>
      </Section>
      <Section name="2 000 people, three to a line" wide>
        <div className="gallery-scroll">
          <VirtualList
            label="People"
            items={MANY}
            keyOf={keyOf}
            line={cell}
            height={52}
            columns={3}
          />
        </div>
      </Section>
      <Section name="2 000 conversations, each as high as its text" wide>
        <div className="gallery-scroll">
          <VirtualList label="Conversations" items={MANY} keyOf={keyOf} line={talk} height={62} />
        </div>
      </Section>
    </>
  );
}
