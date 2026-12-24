import { useState } from "react";
import { TokensField } from "../parts/TokensField";
import { type ThreadRef, useRead } from "../store";

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

type Chosen = Pick<ThreadRef, "id" | "title">;

interface ThreadOfProps {
  readonly thread: Chosen | undefined;
  readonly onChange: (thread: Chosen | undefined) => void;
  /** Who is in the form: the threads they are in come first. */
  readonly people: readonly number[];
}

/** The thread that a conversation, an event or a promise is part of. */
export function ThreadOf({ thread, onChange, people }: ThreadOfProps) {
  const [typed, setTyped] = useState("");
  const threads = useRead("list_threads", {}).data?.threads ?? [];
  const wanted = plain(typed.trim());
  const isTheirs = (one: (typeof threads)[number]) =>
    one.people.some(({ id }) => people.includes(id));
  const found = threads.filter(({ title }) => plain(title).includes(wanted));
  const sorted = [...found.filter(isTheirs), ...found.filter((one) => !isTheirs(one))].slice(0, 6);
  return (
    <TokensField
      label="Part of"
      optional
      words="A thread"
      limit={1}
      tokens={thread ? [{ id: thread.id, name: thread.title }] : []}
      onRemove={() => onChange(undefined)}
      typed={typed}
      onType={setTyped}
      options={sorted.map(({ id, title, people_text }) => ({
        id,
        name: title,
        detail: people_text,
      }))}
      onAdd={(id) => onChange(sorted.find((one) => one.id === id))}
    />
  );
}
