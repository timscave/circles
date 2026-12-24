import { useState } from "react";
import { idsOf, PeopleOf, useChosen } from "../../fields/PeopleOf";
import { RemoveButton } from "../../fields/RemoveButton";
import { ThreadOf } from "../../fields/ThreadOf";
import { wordsOf } from "../../fields/wordsOf";
import { Button, LinkButton } from "../../parts/Button";
import { DateTimeField } from "../../parts/DateField";
import { SidePanel } from "../../parts/Form";
import { ToggleField } from "../../parts/Segmented";
import { TextField } from "../../parts/TextField";
import {
  type EventDetail,
  type EventHow,
  type Problem,
  type ThreadRef,
  useAsk,
  useDay,
  useOpened,
  useToday,
  useWrite,
} from "../../store";
import { useOver } from "../useOver";
import type { OverProps } from "./types";
import "./LogConversation.css";
import "./AddEvent.css";

const HOWS = [
  { id: "in_person", name: "In person" },
  { id: "call", name: "Call" },
  { id: "video", name: "Video" },
] as const;

/** A time he will be with some of his people. With `about.edit` the same panel, filled in. */
export function AddEvent({ about, onClose }: OverProps) {
  const { edit } = about;
  const ask = useAsk();
  const run = useWrite();
  const seen = useOpened();
  const today = useToday();
  const [{ data: event, problem: gone }] = useState(() =>
    edit === undefined
      ? { data: undefined, problem: undefined }
      : ask("get_event", { event: edit }),
  );

  const [what, setWhat] = useState(event?.what ?? "");
  const [people, setPeople] = useChosen(event?.people.map(({ id }) => id) ?? about.with);
  const [how, setHow] = useState<EventHow>(event?.how ?? "in_person");
  const [{ on, at }, setWhen] = useState({
    on: event?.on ?? about.on ?? today,
    at: event?.at ?? "",
  });
  const [thread, setThread] = useState<Pick<ThreadRef, "id" | "title"> | undefined>(() => {
    const { thread: id } = about;
    const start = id === undefined ? undefined : ask("get_thread", { thread: id }).data;
    return event?.thread ?? start;
  });
  const [problem, setProblem] = useState<Problem>();
  const day = useDay(on, at || undefined);

  const save = () => {
    const input = {
      what: what.trim(),
      with: idsOf(people),
      how,
      on,
      at: at || null,
      thread: thread?.id ?? null,
    };
    const sent =
      edit === undefined
        ? run("add_event", input, { quiet: true })
        : run("edit_event", { event: edit, ...input }, { basedOn: seen, quiet: true });
    if (sent.problem) setProblem(sent.problem);
    else onClose();
  };

  const isNew = edit === undefined;
  return (
    <SidePanel
      title={isNew ? "Add an event" : "Edit the event"}
      submit={isNew ? "Add" : "Save"}
      disabled={what.trim() === "" || people.length === 0 || gone !== undefined}
      note={
        event && (
          <RemoveButton
            onRemove={() => {
              run("remove_event", { event: event.id });
              onClose();
            }}
          />
        )
      }
      error={wordsOf(problem ?? gone)}
      onClose={onClose}
      onSubmit={save}
    >
      {event && <Afterwards event={event} onClose={onClose} />}
      <TextField label="What" value={what} onChange={setWhat} placeholder="Lunch" autoFocus />
      <PeopleOf people={people} onChange={setPeople} />
      <div className="how-and-when">
        <ToggleField label="How" options={HOWS} value={how} onChange={setHow} />
        <DateTimeField
          label="When"
          day={on}
          time={at}
          text={day}
          onChange={(newDay, newTime) => setWhen({ on: newDay, at: newTime })}
        />
      </div>
      <ThreadOf thread={thread} onChange={setThread} people={idsOf(people)} />
    </SidePanel>
  );
}

interface AfterwardsProps {
  readonly event: EventDetail;
  readonly onClose: () => void;
}

/** What is left to say about an event once its time has passed. */
function Afterwards({ event: { id, state, ended, conversation }, onClose }: AfterwardsProps) {
  const run = useWrite();
  const { linkTo } = useOver();
  if (state === "over") {
    return (
      <div className="event-over">
        <span className="mono">{ended}</span>
        <LinkButton small look="main" {...linkTo("log", { event: id })}>
          Log how it went
        </LinkButton>
        <Button
          small
          onClick={() => {
            run("event_did_not_happen", { event: id });
            onClose();
          }}
        >
          It did not happen
        </Button>
      </div>
    );
  }
  if (!conversation) return null;
  return (
    <div className="event-over">
      <span>You wrote down how it went.</span>
      <LinkButton small {...linkTo("log", { edit: conversation })}>
        See it
      </LinkButton>
    </div>
  );
}
