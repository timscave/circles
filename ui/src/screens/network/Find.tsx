import { type RefObject, useRef } from "react";
import { FieldBox } from "../../parts/Field";
import { Icon } from "../../parts/Icon";
import { OrganizationMark } from "../../parts/OrganizationMark";
import { Initials } from "../../parts/Person";
import { type Suggestion, Suggestions, useSuggestions } from "../../parts/Suggestions";
import { useRead } from "../../store";
import { counted, keyOf, type Net } from "./net";

/** How many are offered. */
const OFFERED = 8;

/** Those a typed name may mean, the people first. Nothing while nothing is typed. */
export function useFound(typed: string, organizations: boolean): readonly Suggestion[] | undefined {
  const isTyped = typed.trim() !== "";
  const ask = { text: typed, limit: OFFERED };
  const people = useRead("find_names", isTyped ? { ...ask, kind: "people" } : undefined).data;
  const isAsked = isTyped && organizations;
  const places = useRead("find_names", isAsked ? { ...ask, kind: "organizations" } : undefined);
  if (!isTyped) return undefined;
  return [
    ...(people?.found ?? []).map(({ id, name, initials, colour, line }) => ({
      id: keyOf("person", id),
      name,
      detail: line,
      mark: <Initials initials={initials} colour={colour} size={26} />,
    })),
    ...(places.data?.found ?? []).map(({ id, name, initials, line }) => ({
      id: keyOf("organization", id),
      name,
      detail: line,
      mark: <OrganizationMark initials={initials} size={28} />,
    })),
  ].slice(0, OFFERED);
}

const mostLinked = ({ mostLinked }: Net): readonly Suggestion[] =>
  mostLinked.slice(0, OFFERED).map(({ key, name, initials, colour, isOrganization, links }) => ({
    id: key,
    name,
    detail: counted(links, "link"),
    mark: isOrganization ? (
      <OrganizationMark initials={initials} size={28} />
    ) : (
      <Initials initials={initials} colour={colour} size={26} />
    ),
  }));

interface FindProps {
  readonly net: Net;
  readonly organizations: boolean;
  readonly typed: string;
  readonly onType: (text: string) => void;
  readonly found: readonly Suggestion[] | undefined;
  readonly field: RefObject<HTMLInputElement | null>;
  readonly onChoose: (key: string) => void;
}

/** Finds one in the picture and leaves nobody out of it: without the others, the links would go too. */
export function Find(props: FindProps) {
  const { net, organizations, typed, onType, found, field, onChoose } = props;
  const label = organizations ? "Find a person or an organization" : "Find a person";
  const box = useRef<HTMLSpanElement>(null);
  const options = found ?? mostLinked(net);
  const list = useSuggestions({
    options,
    onPick: ({ id }) => {
      onType("");
      onChoose(`${id}`);
    },
    nothing: found?.length === 0 ? "Nothing found." : undefined,
  });
  return (
    <span ref={box}>
      <FieldBox look="field-filter network-find">
        <Icon name="search" size={15} />
        <input
          ref={field}
          type="text"
          aria-label={label}
          aria-keyshortcuts="/"
          placeholder={label}
          autoComplete="off"
          {...list.attributes}
          value={typed}
          onChange={({ target }) => {
            onType(target.value);
            list.show();
          }}
          onFocus={list.show}
          onClick={list.show}
          onBlur={list.hide}
          onKeyDown={(event) => {
            if (event.key === "Escape" && typed !== "") {
              event.preventDefault();
              onType("");
            } else list.onKeyDown(event);
          }}
        />
      </FieldBox>
      {list.isShown && (
        <Suggestions
          label={label}
          of={list}
          field={box}
          title={found || options.length === 0 ? undefined : "Most linked"}
        />
      )}
    </span>
  );
}
