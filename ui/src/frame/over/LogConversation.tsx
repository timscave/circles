import { useState } from "react";
import { NextNote } from "../../fields/NextNote";
import { type Chosen, idsOf, nameOf, newNamesOf, PeopleOf, useChosen } from "../../fields/PeopleOf";
import { NEW_PROMISE, PromiseFields, type PromiseText } from "../../fields/PromiseFields";
import { RemoveButton } from "../../fields/RemoveButton";
import { ThreadOf } from "../../fields/ThreadOf";
import { wordsOf } from "../../fields/wordsOf";
import { Button } from "../../parts/Button";
import { Checkbox } from "../../parts/Checkbox";
import { DateField } from "../../parts/DateField";
import { FormPart, SidePanel } from "../../parts/Form";
import { ToggleField } from "../../parts/Segmented";
import { Select } from "../../parts/Select";
import { TextArea } from "../../parts/TextField";
import {
  type EventView,
  type How,
  type LogConversationInput,
  type Problem,
  type PromiseView,
  type Ref,
  type ThreadRef,
  useAsk,
  useDay,
  useOpened,
  usePreview,
  useRead,
  useToday,
  useWrite,
} from "../../store";
import type { OverProps } from "./types";
import "./LogConversation.css";

const HOWS = [
  { id: "call", name: "Call" },
  { id: "in_person", name: "In person" },
  { id: "message", name: "Message" },
  { id: "email", name: "Email" },
] as const;

const howOf = (event: EventView | undefined): How =>
  event?.how === "in_person" ? "in_person" : "call";

export function LogConversation({ about, onClose }: OverProps) {
  return about.edit === undefined ? (
    <NewConversation about={about} onClose={onClose} />
  ) : (
    <EditConversation id={about.edit} onClose={onClose} />
  );
}

interface Fact {
  readonly key: number;
  readonly text: string;
  readonly person: string;
}
type Promised = Omit<Fact, "text"> & { readonly promise: PromiseText };

/** Someone in the form as a write names them. */
const refOf = (one: Chosen): Ref => ("new" in one ? one.new : one.id);

function NewConversation({ about, onClose }: OverProps) {
  const ask = useAsk();
  const run = useWrite();
  const today = useToday();
  const [start] = useState(() => {
    const { event: id, thread: threadId } = about;
    const event = id === undefined ? undefined : ask("get_event", { event: id }).data;
    const thread =
      threadId === undefined ? undefined : ask("get_thread", { thread: threadId }).data;
    return { event, thread: thread ?? event?.thread ?? undefined };
  });

  const [people, setPeople] = useChosen(about.with ?? start.event?.people.map(({ id }) => id));
  /** The one open thread somebody is in, which is most often what it was about. */
  const threadOf = (chosen: readonly Chosen[]): ThreadRef | undefined => {
    const [only, ...others] = idsOf(chosen);
    if (only === undefined || others.length > 0) return undefined;
    const threads = ask("get_person", { person: only }).data?.threads ?? [];
    return threads.length === 1 ? threads[0] : undefined;
  };
  const [picked, setPicked] = useState<{ thread: Pick<ThreadRef, "id" | "title"> | undefined }>();
  const thread = picked ? picked.thread : (start.thread ?? threadOf(people));
  const [how, setHow] = useState<How>(() => howOf(start.event));
  const [on, setOn] = useState(about.on ?? start.event?.on ?? today);
  const [said, setSaid] = useState("");
  const [kept, setKept] = useState<ReadonlySet<number>>(new Set());
  const [promises, setPromises] = useState<readonly Promised[]>([]);
  const [facts, setFacts] = useState<readonly Fact[]>([]);
  const [problem, setProblem] = useState<Problem>();
  const day = useDay(on);
  const open = useOpenWith(people);

  const base: LogConversationInput = {
    with: idsOf(people),
    new_people: newNamesOf(people),
    how,
    on,
    event: start.event?.id ?? null,
    thread: thread?.id ?? null,
    kept: open.map(({ id }) => id).filter((id) => kept.has(id)),
  };
  const preview = usePreview("log_conversation", people.length > 0 ? base : undefined);

  const whose = (person: string): { person: Ref } | Record<string, never> => {
    const one = people.find((other) => nameOf(other) === person) ?? people[0];
    return one && people.length > 1 ? { person: refOf(one) } : {};
  };
  const save = () => {
    const sent = run(
      "log_conversation",
      {
        ...base,
        said: said.trim(),
        promises: promises
          .filter(({ promise }) => promise.what.trim())
          .map(({ promise, person }) => ({
            what: promise.what.trim(),
            owes: promise.owes,
            due: promise.due ?? null,
            ...whose(person),
          })),
        keep_in_mind: facts
          .filter(({ text }) => text.trim())
          .map(({ text, person }) => ({ text: text.trim(), ...whose(person) })),
      },
      { quiet: true },
    );
    if (sent.problem) setProblem(sent.problem);
    else onClose();
  };

  const [one, second] = people;
  const only = one && !second ? firstName(one) : undefined;
  const nextKey =
    1 + Math.max(0, ...promises.map(({ key }) => key), ...facts.map(({ key }) => key));
  const first = one ? nameOf(one) : "";
  /** Whose a promise or a fact is, once there are several people. */
  const choice = (person: string, onChange: (person: string) => void) =>
    second && (
      <Select
        label="Whose"
        value={person}
        options={people.map((other) => ({ id: nameOf(other), name: nameOf(other) }))}
        onChange={onChange}
      />
    );

  return (
    <SidePanel
      title="Log a conversation"
      submit="Save"
      disabled={people.length === 0}
      note={<NextNote contacts={preview.result?.next_contacts ?? []} />}
      error={wordsOf(problem ?? preview.problem)}
      onClose={onClose}
      onSubmit={save}
    >
      <PeopleOf people={people} onChange={setPeople} canAdd autoFocus={people.length === 0} />
      <ThreadOf
        thread={thread}
        onChange={(other) => setPicked({ thread: other })}
        people={idsOf(people)}
      />
      <HowAndWhen how={how} onHow={setHow} on={on} day={day} onDay={setOn} />
      <TextArea
        label="What was said"
        value={said}
        onChange={setSaid}
        placeholder="A line or two is enough."
        autoFocus={people.length > 0}
      />
      <Kept promises={open} kept={kept} onChange={setKept} />
      {promises.map(({ key, promise, person }) => {
        const change = (next: Partial<Promised>) =>
          setPromises(promises.map((other) => (other.key === key ? { ...other, ...next } : other)));
        return (
          <FormPart
            key={key}
            title="A promise"
            onRemove={() => setPromises(promises.filter((other) => other.key !== key))}
          >
            <PromiseFields
              value={promise}
              onChange={(next) => change({ promise: next })}
              other={only ?? "Someone else"}
            />
            {choice(person, (next) => change({ person: next }))}
          </FormPart>
        );
      })}
      {facts.map(({ key, text, person }) => {
        const change = (next: Partial<Fact>) =>
          setFacts(facts.map((other) => (other.key === key ? { ...other, ...next } : other)));
        return (
          <FormPart
            key={key}
            title={only ? `Something to keep about ${only}` : "Something to keep"}
            onRemove={() => setFacts(facts.filter((other) => other.key !== key))}
          >
            <TextArea
              label="Keep in mind"
              value={text}
              onChange={(next) => change({ text: next })}
              lines={2}
            />
            {choice(person, (next) => change({ person: next }))}
          </FormPart>
        );
      })}
      <div className="form-adds">
        <Button
          look="add"
          onClick={() =>
            setPromises([...promises, { key: nextKey, promise: NEW_PROMISE, person: first }])
          }
        >
          + A promise
        </Button>
        <Button
          look="add"
          onClick={() => setFacts([...facts, { key: nextKey, text: "", person: first }])}
        >
          + Something to keep{only && ` about ${only}`}
        </Button>
      </div>
    </SidePanel>
  );
}

const firstName = (one: Chosen): string => nameOf(one).split(" ")[0] ?? "";

interface HowAndWhenProps {
  readonly how: How;
  readonly onHow: (how: How) => void;
  readonly on: string;
  /** The same day in words. */
  readonly day: string;
  readonly onDay: (day: string) => void;
}

/** How they talked, and the day. */
export function HowAndWhen({ how, onHow, on, day, onDay }: HowAndWhenProps) {
  return (
    <div className="how-and-when">
      <ToggleField label="How" options={HOWS} value={how} onChange={onHow} />
      <DateField label="When" value={on} text={day} onChange={onDay} />
    </div>
  );
}

/** The open promises on both sides with any of them. */
function useOpenWith(people: readonly Chosen[]): readonly PromiseView[] {
  const { data } = useRead("list_promises", { limit: 5000 });
  const ids = idsOf(people);
  const all = [...(data?.you_promised ?? []), ...(data?.promised_to_you ?? [])];
  return all.filter((promise) => promise.people.some(({ id }) => ids.includes(id)));
}

interface KeptProps {
  readonly promises: readonly PromiseView[];
  readonly kept: ReadonlySet<number>;
  readonly onChange: (kept: ReadonlySet<number>) => void;
}

/** The open promises, to tick the ones that were kept meanwhile. */
function Kept({ promises, kept, onChange }: KeptProps) {
  if (promises.length === 0) return null;
  return (
    <fieldset className="kept">
      <legend className="label">Kept since last time?</legend>
      {promises.map(({ id, what, owes, due, by, people: whose }) => {
        const who = owes === "you" ? "you" : whose.map(({ first_name }) => first_name).join(", ");
        return (
          <Checkbox
            key={id}
            label={what}
            detail={due ? `${who} · ${by}` : who}
            checked={kept.has(id)}
            onChange={(isKept) => {
              const next = new Set(kept);
              if (isKept) next.add(id);
              else next.delete(id);
              onChange(next);
            }}
          />
        );
      })}
    </fieldset>
  );
}

function EditConversation({ id, onClose }: { readonly id: number; readonly onClose: () => void }) {
  const { data: conversation, problem: gone } = useRead("get_conversation", { conversation: id });
  const seen = useOpened();
  const run = useWrite();
  const [people, setPeople] = useChosen(conversation?.people.map((one) => one.id));
  const [thread, setThread] = useState<Pick<ThreadRef, "id" | "title"> | undefined>(
    conversation?.thread ?? undefined,
  );
  const [how, setHow] = useState<How>(conversation?.how ?? "call");
  const [on, setOn] = useState(conversation?.on ?? "");
  const [said, setSaid] = useState(conversation?.said ?? "");
  const [problem, setProblem] = useState<Problem>();
  const day = useDay(on);

  const save = () => {
    const input = {
      conversation: id,
      with: idsOf(people),
      thread: thread?.id ?? null,
      how,
      on,
      said: said.trim(),
    };
    const sent = run("edit_conversation", input, { basedOn: seen, quiet: true });
    if (sent.problem) setProblem(sent.problem);
    else onClose();
  };
  return (
    <SidePanel
      title="Edit the conversation"
      submit="Save"
      disabled={people.length === 0 || !conversation}
      note={
        conversation && (
          <RemoveButton
            onRemove={() => {
              run("remove_conversation", { conversation: id });
              onClose();
            }}
          />
        )
      }
      error={wordsOf(problem ?? gone)}
      onClose={onClose}
      onSubmit={save}
    >
      <PeopleOf people={people} onChange={setPeople} />
      <ThreadOf thread={thread} onChange={setThread} people={idsOf(people)} />
      <HowAndWhen how={how} onHow={setHow} on={on} day={day} onDay={setOn} />
      <TextArea label="What was said" value={said} onChange={setSaid} autoFocus />
    </SidePanel>
  );
}
