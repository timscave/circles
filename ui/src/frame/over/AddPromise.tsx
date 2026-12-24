import { useState } from "react";
import { type Chosen, idsOf, nameOf, PeopleOf, useChosen } from "../../fields/PeopleOf";
import { NEW_PROMISE, PromiseFields, type PromiseText } from "../../fields/PromiseFields";
import { RemoveButton } from "../../fields/RemoveButton";
import { ThreadOf } from "../../fields/ThreadOf";
import { wordsOf } from "../../fields/wordsOf";
import { Button } from "../../parts/Button";
import { SidePanel } from "../../parts/Form";
import { type Problem, type ThreadRef, useAsk, useOpened, useWrite } from "../../store";
import type { OverProps } from "./types";
import "./AddPromise.css";

/** Adds a promise, or edits the one of `about.edit`. With a day in `about.on` it opens on the day. */
export function AddPromise(props: OverProps) {
  const { edit } = props.about;
  return edit === undefined ? <NewPromise {...props} /> : <EditPromise {...props} id={edit} />;
}

type Thread = Pick<ThreadRef, "id" | "title"> | undefined;

/** The first name of the one it is with, for the choice of who promised. */
const otherOf = ([one, second]: readonly Chosen[]): string =>
  (one && !second && nameOf(one).split(" ")[0]) || "Someone else";

function NewPromise({ about, onClose }: OverProps) {
  const ask = useAsk();
  const run = useWrite();
  const [people, setPeople] = useChosen(about.with);
  const [promise, setPromise] = useState<PromiseText>({ ...NEW_PROMISE, due: about.on });
  const [thread, setThread] = useState<Thread>(() =>
    about.thread === undefined ? undefined : ask("get_thread", { thread: about.thread }).data,
  );
  const [problem, setProblem] = useState<Problem>();

  const save = () => {
    const sent = run(
      "add_promise",
      {
        with: idsOf(people),
        what: promise.what.trim(),
        owes: promise.owes,
        due: promise.due ?? null,
        thread: thread?.id ?? null,
      },
      { quiet: true },
    );
    if (sent.problem) setProblem(sent.problem);
    else onClose();
  };
  return (
    <SidePanel
      title="Add a promise"
      submit="Add"
      disabled={people.length === 0 || !promise.what.trim()}
      error={wordsOf(problem)}
      onClose={onClose}
      onSubmit={save}
    >
      <PeopleOf people={people} onChange={setPeople} autoFocus={people.length === 0} />
      <PromiseFields
        value={promise}
        onChange={setPromise}
        other={otherOf(people)}
        focusOn={people.length > 0 ? "what" : undefined}
      />
      <ThreadOf thread={thread} onChange={setThread} people={idsOf(people)} />
    </SidePanel>
  );
}

interface EditPromiseProps extends OverProps {
  readonly id: number;
}

function EditPromise({ id, about, onClose }: EditPromiseProps) {
  const ask = useAsk();
  const [before] = useState(() => ask("get_promise", { promise: id }).data);
  const seen = useOpened();
  const run = useWrite();
  const [people, setPeople] = useChosen(before?.people.map(({ id }) => id));
  const [promise, setPromise] = useState<PromiseText>({
    what: before?.what ?? "",
    owes: before?.owes ?? "you",
    due: about.on ?? before?.due ?? undefined,
  });
  const [thread, setThread] = useState<Thread>(before?.thread ?? undefined);
  const [problem, setProblem] = useState<Problem>();
  if (!before) {
    return (
      <SidePanel
        title="Edit the promise"
        submit="Save"
        disabled
        onClose={onClose}
        onSubmit={onClose}
      >
        <p>This promise is not there any more.</p>
      </SidePanel>
    );
  }

  const save = () => {
    const input = {
      promise: id,
      with: idsOf(people),
      what: promise.what.trim(),
      owes: promise.owes,
      due: promise.due ?? null,
      thread: thread?.id ?? null,
    };
    const sent = run("edit_promise", input, { basedOn: seen, quiet: true });
    if (sent.problem) setProblem(sent.problem);
    else onClose();
  };
  const end = (name: "let_go_promise" | "remove_promise") => {
    run(name, { promise: id });
    onClose();
  };
  return (
    <SidePanel
      title="Edit the promise"
      submit="Save"
      disabled={people.length === 0 || !promise.what.trim()}
      note={
        <span className="promise-ends">
          <RemoveButton onRemove={() => end("remove_promise")} />
          {before.state === "open" && (
            <Button look="quiet" onClick={() => end("let_go_promise")}>
              Let it go
            </Button>
          )}
        </span>
      }
      error={wordsOf(problem)}
      onClose={onClose}
      onSubmit={save}
    >
      <PeopleOf people={people} onChange={setPeople} />
      <PromiseFields
        value={promise}
        onChange={setPromise}
        other={otherOf(people)}
        focusOn={about.on ? "day" : "what"}
      />
      <ThreadOf thread={thread} onChange={setThread} people={idsOf(people)} />
    </SidePanel>
  );
}
