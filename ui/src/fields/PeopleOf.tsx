import { useState } from "react";
import { PeopleField } from "../parts/TokensField";
import { type PersonRef, useAsk, useRead } from "../store";

/** Somebody in a field: one of his people, or a name that is added when the form is saved. */
export type Chosen = Pick<PersonRef, "id" | "name" | "initials" | "colour"> | { new: string };

export const idsOf = (people: readonly Chosen[]): number[] =>
  people.flatMap((one) => ("id" in one ? [one.id] : []));
export const newNamesOf = (people: readonly Chosen[]): string[] =>
  people.flatMap((one) => ("new" in one ? [one.new] : []));
export const nameOf = (one: Chosen): string => ("new" in one ? one.new : one.name);

/** The people a form starts from. Someone who was deleted meanwhile is left out. */
export function useChosen(start: readonly number[] | undefined) {
  const ask = useAsk();
  return useState<readonly Chosen[]>(() =>
    (start ?? []).flatMap((person) => ask("get_person", { person }).data ?? []),
  );
}

interface PeopleOfProps {
  readonly label?: string;
  readonly people: readonly Chosen[];
  readonly onChange: (people: readonly Chosen[]) => void;
  /** For a form that can add someone with it. */
  readonly canAdd?: boolean;
  readonly autoFocus?: boolean;
  readonly error?: string;
}

/** The people of a conversation, an event, a promise or a thread, found by name as he types. */
export function PeopleOf(props: PeopleOfProps) {
  const { label = "With", people, onChange, canAdd, error, ...rest } = props;
  const [typed, setTyped] = useState("");
  const there = idsOf(people);
  const { data } = useRead("find_names", {
    kind: "people",
    text: typed,
    // Room for the ones who are in the field already.
    limit: 6 + there.length,
  });
  const found = (data?.found ?? []).filter(({ id }) => !there.includes(id)).slice(0, 6);
  const isNobody = !canAdd && data?.found.length === 0 && typed.trim() !== "";
  return (
    <PeopleField
      {...rest}
      error={isNobody ? `Nobody here is called ${typed.trim()}.` : error}
      label={label}
      tokens={people.map((one) => ("new" in one ? { id: `new ${one.new}`, name: one.new } : one))}
      onRemove={(token) =>
        onChange(people.filter((one) => ("new" in one ? `new ${one.new}` : one.id) !== token))
      }
      typed={typed}
      onType={setTyped}
      options={found.map(({ line, ...one }) => ({ ...one, detail: line }))}
      onAdd={(id) => {
        const one = found.find((person) => person.id === id);
        if (one) onChange([...people, one]);
      }}
      onNew={
        canAdd && !data?.same
          ? (name) => {
              if (!newNamesOf(people).includes(name)) onChange([...people, { new: name }]);
            }
          : undefined
      }
    />
  );
}
