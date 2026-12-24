import { type KeyboardEvent, type ReactNode, useId, useRef } from "react";
import { CircleSquare } from "./CircleName";
import type { CircleColour } from "./colours";
import { type FieldProps, fieldAttributes, Labelled } from "./Field";
import { Icon } from "./Icon";
import { Initials } from "./Person";
import { type Suggestion, Suggestions, useSuggestions } from "./Suggestions";
import "./TokensField.css";

export interface Token {
  readonly id: string | number;
  readonly name: string;
  readonly mark?: ReactNode;
}

interface TokensFieldProps extends FieldProps {
  readonly tokens: readonly Token[];
  readonly onRemove: (id: Token["id"]) => void;
  /** The text being typed. It is emptied when a token is added. */
  readonly typed: string;
  readonly onType: (text: string) => void;
  /** What fits the text, without the ones that are in the field. */
  readonly options: readonly Suggestion[];
  readonly onAdd: (id: Token["id"]) => void;
  /** Offers to add what was typed, in a last line, unless one of the options has that very name. */
  readonly onNew?: (name: string) => void;
  readonly newWords?: (name: string) => string;
  /** In the field while there is room for more: "Add someone". */
  readonly words?: string;
  /** How many it holds at most: a conversation is part of one thread. */
  readonly limit?: number;
}

/** Several of something, each a token that can be taken out. Backspace takes out the last one. */
export function TokensField(props: TokensFieldProps) {
  const { label, optional, error, tokens, onRemove, typed, onType, options, onAdd, onNew } = props;
  const { newWords = (name) => `+ Add ${name}`, words = "Add", limit = Infinity } = props;
  const id = useId();
  const field = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const wanted = typed.trim();
  const isThere = options.some(({ name }) => name === wanted);

  const list = useSuggestions({
    options,
    onPick: (option) => {
      onAdd(option.id);
      onType("");
    },
    fresh:
      onNew && wanted !== "" && !isThere
        ? {
            words: newWords(wanted),
            onPick: () => {
              onNew(wanted);
              onType("");
            },
          }
        : undefined,
  });

  const remove = (token: Token["id"]) => {
    onRemove(token);
    // The field comes back once there is room again.
    requestAnimationFrame(() => input.current?.focus());
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (list.onKeyDown(event)) return;
    const last = tokens.at(-1);
    if (event.key === "Backspace" && typed === "" && last) onRemove(last.id);
  };

  return (
    <Labelled label={label} optional={optional} error={error} htmlFor={id}>
      <span ref={field} className="field tokens">
        {tokens.map(({ id: token, name, mark }) => (
          <span key={token} className="token">
            {mark}
            {name}
            <button type="button" aria-label={`Remove ${name}`} onClick={() => remove(token)}>
              <Icon name="close" size={12} />
            </button>
          </span>
        ))}
        {tokens.length < limit && (
          <input
            ref={input}
            {...fieldAttributes(id, props)}
            {...list.attributes}
            value={typed}
            placeholder={words}
            onChange={(event) => {
              onType(event.target.value);
              list.show();
            }}
            onClick={list.show}
            onKeyDown={onKeyDown}
            onBlur={list.hide}
          />
        )}
        {list.isShown && <Suggestions label={label} of={list} field={field} />}
      </span>
    </Labelled>
  );
}

export interface PersonOption {
  readonly id: string | number;
  readonly name: string;
  /** Nothing for someone who is about to be added. */
  readonly initials?: string;
  readonly colour?: CircleColour | null;
  /** The role and the organization. */
  readonly detail?: string;
}

type Marked<Option> = Omit<TokensFieldProps, "tokens" | "options" | "limit"> & {
  readonly tokens: readonly Option[];
  readonly options: readonly Option[];
};

const personMark = (person: PersonOption) => ({
  ...person,
  mark: person.initials !== undefined && (
    <Initials initials={person.initials} colour={person.colour ?? null} size={22} />
  ),
});

/** The people of a conversation, an event or a thread. An unknown name can be added. */
export function PeopleField({ tokens, options, ...rest }: Marked<PersonOption>) {
  return (
    <TokensField
      words="Add someone"
      newWords={(name) => `+ Add ${name} as a person`}
      {...rest}
      tokens={tokens.map(personMark)}
      options={options.map(personMark)}
    />
  );
}

export interface CircleOption {
  readonly id: string | number;
  readonly name: string;
  readonly colour: CircleColour;
}

const circleMark = (circle: CircleOption) => ({
  ...circle,
  mark: <CircleSquare colour={circle.colour} />,
});

/** The circles of a person. */
export function CirclesField({ tokens, options, ...rest }: Marked<CircleOption>) {
  return (
    <TokensField {...rest} tokens={tokens.map(circleMark)} options={options.map(circleMark)} />
  );
}
