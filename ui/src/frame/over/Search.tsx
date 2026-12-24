import {
  type KeyboardEvent,
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { type To, useNavigate } from "react-router";
import { classes } from "../../parts/classes";
import { Icon } from "../../parts/Icon";
import { Modal } from "../../parts/Modal";
import { OrganizationMark } from "../../parts/OrganizationMark";
import { Initials } from "../../parts/Person";
import { type Group, type GroupKind, type Hit, type Part, useAsk, useRead } from "../../store";
import { organizationAt, personAt, threadAt } from "../addresses";
import { lastOpened } from "../recent";
import { useOver } from "../useOver";
import type { OverProps } from "./types";
import "./Search.css";

const GROUPS: Readonly<Record<GroupKind, string>> = {
  organizations: "Organizations",
  people: "People",
  threads: "Threads",
  promises: "Promises",
  conversations: "Conversations",
  profiles: "Profiles",
};
/** How many lines "See all" shows. */
const ALL = 200;

/** Where a line leads. A promise and a conversation open over the page of their person. */
function addressOf({ entity, id, person }: Hit): To {
  if (entity === "organization") return organizationAt(id);
  if (entity === "thread") return threadAt(id);
  if (entity === "person" || !person) return personAt(id);
  const over = entity === "promise" ? "promise" : "log";
  return { pathname: personAt(person), search: `over=${over}&over.edit=${id}` };
}

const Found = ({ parts }: { readonly parts: readonly Part[] }) =>
  parts.map(({ text, hit }, at) => {
    // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one text have no other name
    return hit ? <mark key={at}>{text}</mark> : <span key={at}>{text}</span>;
  });

function MarkOf({ hit: { entity, initials, colour } }: { readonly hit: Hit }) {
  if (entity === "organization") return <OrganizationMark initials={initials ?? ""} size={28} />;
  if (entity === "person") return <Initials initials={initials ?? ""} colour={colour} size={30} />;
  return (
    <span className="search-icon">
      <Icon name={entity === "thread" ? "threads" : "promises"} size={15} />
    </span>
  );
}

function HitLine({ kind, hit }: { readonly kind: GroupKind; readonly hit: Hit }) {
  if (kind === "conversations" || kind === "profiles") {
    return (
      <>
        {kind === "profiles" ? <MarkOf hit={hit} /> : <time>{hit.day}</time>}
        <p>
          <b>
            <Found parts={hit.title} />
          </b>
          {hit.end && <small>{hit.end}</small>}
          <Found parts={hit.text} />
        </p>
      </>
    );
  }
  return (
    <>
      <MarkOf hit={hit} />
      <p>
        <b>
          <Found parts={hit.title} />
        </b>
        <span className="search-text">
          <Found parts={hit.text} />
        </span>
      </p>
      <span className="search-end mono">{hit.end}</span>
    </>
  );
}

/** The people opened last, while nothing is typed. One who was deleted since is left out. */
function useRecent(): readonly Hit[] {
  const ask = useAsk();
  return useState(() =>
    lastOpened().flatMap((person): Hit[] => {
      const { data } = ask("get_person", { person });
      if (!data) return [];
      const { id, name, initials, colour, role, next } = data;
      const parts = { title: [{ text: name }], text: [{ text: role }] };
      return [{ entity: "person", id, initials, colour, ...parts, end: next?.short ?? "" }];
    }),
  )[0];
}

interface SearchLine {
  readonly key: string;
  readonly look?: string;
  readonly what: ReactNode;
  readonly take: () => void;
}
interface SearchGroup {
  readonly name?: string;
  readonly total?: number;
  readonly lines: readonly SearchLine[];
}

/** Ctrl K: finds anything there is, and opens it. */
export function Search({ onClose }: OverProps) {
  const [text, setText] = useState("");
  /** The one group that is shown whole. */
  const [only, setOnly] = useState<GroupKind>();
  const [lit, setLit] = useState(0);
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { open } = useOver();
  const recent = useRecent();
  const typed = text.trim();
  const { data } = useRead("search", { text: typed, ...(only && { group: only, limit: ALL }) });

  const lineOf =
    (kind: GroupKind) =>
    (hit: Hit): SearchLine => ({
      key: `${kind} ${hit.id}`,
      ...((kind === "conversations" || kind === "profiles") && { look: `search-${kind}` }),
      what: <HitLine kind={kind} hit={hit} />,
      // In the place of the search, so that Back goes to the screen it was opened on.
      take: () => navigate(addressOf(hit), { replace: true }),
    });
  const seeAll = ({ kind, total }: Group): SearchLine => ({
    key: `all ${kind}`,
    look: "search-all",
    what: `See all ${total}`,
    take: () => {
      setOnly(kind);
      setLit(0);
    },
  });
  const add: SearchLine = {
    key: "add",
    look: "search-add",
    what: (
      <>
        <span className="search-icon">
          <Icon name="plus" size={15} />
        </span>
        <b>Add {typed} as a person</b>
      </>
    ),
    take: () => open("person", { name: typed }),
  };

  const found = (data?.groups ?? []).map((group): SearchGroup => {
    const lines = group.hits.map(lineOf(group.kind));
    const isWhole = only !== undefined || group.total <= group.hits.length;
    return {
      name: GROUPS[group.kind],
      total: group.total,
      lines: isWhole ? lines : [...lines, seeAll(group)],
    };
  });
  const isNothing = typed !== "" && found.length === 0;
  const groups =
    typed === ""
      ? [{ name: "Recent", lines: recent.map(lineOf("people")) }]
      : isNothing
        ? [{ lines: [add] }]
        : found;
  const lines = groups.flatMap((group) => group.lines);
  const at = Math.min(lit, lines.length - 1);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `at` decides what is in view
  useLayoutEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [at]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    const count = lines.length;
    if (event.key === "ArrowDown") setLit(count && (at + 1) % count);
    else if (event.key === "ArrowUp") setLit(count && (at + count - 1) % count);
    else if (event.key === "Enter") lines[at]?.take();
    else return;
    event.preventDefault();
  };

  let index = 0;
  const draw = ({ key, look, what, take }: SearchLine) => {
    const line = index++;
    return (
      // biome-ignore lint/a11y/useKeyWithClickEvents: the keys are the field's, which keeps the focus
      // biome-ignore lint/a11y/useFocusableInteractive: as above
      <div
        key={key}
        id={`${id}-${line}`}
        role="option"
        aria-selected={line === at}
        className={classes("search-line", look)}
        onClick={take}
        onMouseMove={() => setLit(line)}
      >
        {what}
      </div>
    );
  };

  return (
    <Modal look="box" label="Search" onClose={onClose}>
      <div className="search">
        <div className="search-field">
          <Icon name="search" size={18} />
          <input
            type="text"
            value={text}
            placeholder="A name, a company, or a word that was said"
            aria-label="Search"
            role="combobox"
            aria-expanded={lines.length > 0}
            aria-controls={`${id}-list`}
            aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
            aria-autocomplete="list"
            spellCheck={false}
            onChange={(event) => {
              setText(event.target.value);
              setOnly(undefined);
              setLit(0);
            }}
            onKeyDown={onKeyDown}
          />
          <kbd>esc</kbd>
        </div>
        {(isNothing || lines.length === 0) && (
          <p className="search-none" role="status">
            {isNothing ? "Nothing found." : "The people you opened last will be here."}
          </p>
        )}
        <div
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label="Found"
          className="search-list"
          onMouseDown={(event) => event.preventDefault()}
        >
          {groups.map(({ name, total, lines: own }) => (
            // biome-ignore lint/a11y/useSemanticElements: a fieldset is for a form
            <div key={name ?? "add"} role="group" aria-label={name}>
              {name !== undefined && own.length > 0 && (
                <p className="search-head" aria-hidden="true">
                  <span>{name}</span>
                  <span>{total}</span>
                </p>
              )}
              {own.map(draw)}
            </div>
          ))}
        </div>
        <p className="search-foot mono" aria-hidden="true">
          <span>↑↓ move</span>
          <span>↵ open</span>
        </p>
      </div>
    </Modal>
  );
}
