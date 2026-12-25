import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { classes } from "./classes";
import "./Suggestions.css";

export interface Suggestion {
  readonly id: string | number;
  readonly name: string;
  /** What tells it from another: the role and the organization, or the sector and the city. */
  readonly detail?: string;
  readonly mark?: ReactNode;
}

interface Offer {
  /** What fits the typed text, the best first. */
  readonly options: readonly Suggestion[];
  readonly onPick: (option: Suggestion) => void;
  /** The last line, which makes what was typed: "+ Create “Cor” as a new organization". */
  readonly fresh?: { readonly words: string; readonly onPick: () => void };
  /** What it says when nothing fits: "Nothing found." Without it there is no list then. */
  readonly nothing?: string | undefined;
  /** The line Enter takes at first. `none` when the list only warns, so that Enter does nothing. */
  readonly start?: "first" | "none";
}

/** The keys of a field that suggests: the arrows go through the lines, Enter takes one, Esc closes. */
export function useSuggestions(offer: Offer) {
  const { options, onPick, fresh, nothing, start = "first" } = offer;
  const id = useId();
  const first = start === "first" ? 0 : -1;
  const [isOpen, setOpen] = useState(false);
  const [lit, setLit] = useState(first);
  const count = options.length + (fresh ? 1 : 0);
  const at = Math.min(lit, count - 1);
  const isShown = isOpen && (count > 0 || nothing !== undefined);

  const show = () => {
    setOpen(true);
    setLit(first);
  };
  const hide = () => setOpen(false);
  const take = (line: number) => {
    const option = options[line];
    if (option) onPick(option);
    else fresh?.onPick();
    hide();
  };

  /** True when the key was for the list. */
  const onKeyDown = (event: KeyboardEvent): boolean => {
    const isDown = event.key === "ArrowDown";
    if (isDown || event.key === "ArrowUp") {
      if (!isShown) show();
      else if (count > 0) setLit(isDown ? (at + 1) % count : (Math.max(at, 0) + count - 1) % count);
    } else if (event.key === "Enter" && !event.ctrlKey && isShown && at >= 0) take(at);
    else if (event.key === "Escape" && isShown) hide();
    else return false;
    event.preventDefault();
    return true;
  };

  const attributes = {
    role: "combobox",
    "aria-expanded": isShown,
    "aria-controls": isShown ? `${id}-list` : undefined,
    "aria-activedescendant": isShown && at >= 0 ? `${id}-${at}` : undefined,
    "aria-autocomplete": "list",
    spellCheck: false,
  } as const;
  return { id, options, fresh, nothing, lit: at, isShown, show, hide, take, onKeyDown, attributes };
}

const WIDTH = 318;
const HEIGHT = 300;

/** Under the field, or over it when there is more room there. A narrow field shares its right edge. */
function placeAt(field: DOMRect): CSSProperties {
  const below = window.innerHeight - field.bottom;
  const isAbove = below < HEIGHT && field.top > below;
  const width = Math.max(WIDTH, field.width);
  const left = Math.max(8, field.right - width);
  const side = isAbove ? { bottom: window.innerHeight - field.top + 4 } : { top: field.bottom + 4 };
  return { ...side, left, width, maxHeight: Math.min(HEIGHT, isAbove ? field.top : below) - 12 };
}

interface SuggestionsProps {
  readonly label: string;
  readonly of: ReturnType<typeof useSuggestions>;
  /** The box the list hangs under. */
  readonly field: RefObject<HTMLElement | null>;
  /** Over the lines: "Already in People". */
  readonly title?: string;
}

export function Suggestions({ label, of, field, title }: SuggestionsProps) {
  const { id, options, fresh, nothing, lit, take } = of;
  const list = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<CSSProperties>();

  // The field can grow by a line, so this looks after every drawing.
  useLayoutEffect(() => {
    const follow = () => {
      if (!field.current) return;
      const next = placeAt(field.current.getBoundingClientRect());
      setPlace((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    };
    follow();
    window.addEventListener("resize", follow);
    window.addEventListener("scroll", follow, true);
    return () => {
      window.removeEventListener("resize", follow);
      window.removeEventListener("scroll", follow, true);
    };
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: `lit` decides what is in view
  useLayoutEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [lit]);

  const line = (index: number, look: string, children: ReactNode, key?: string | number) => (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the keys are the field's, which keeps the focus
    // biome-ignore lint/a11y/useFocusableInteractive: as above
    <div
      key={key}
      id={`${id}-${index}`}
      role="option"
      aria-selected={index === lit}
      className={classes("suggestion", look)}
      onClick={() => take(index)}
    >
      {children}
    </div>
  );

  return (
    <div
      ref={list}
      id={`${id}-list`}
      role="listbox"
      aria-label={label}
      // A list that scrolls would be a stop of Tab, and it goes away with the focus of the field.
      tabIndex={-1}
      className="suggestions"
      style={place}
      // The focus stays in the field, so that a click on a line is not a way out of it.
      onMouseDown={(event) => event.preventDefault()}
    >
      {title !== undefined && <p>{title}</p>}
      {nothing !== undefined && options.length === 0 && !fresh && <p>{nothing}</p>}
      {options.map(({ id: key, name, detail, mark }, index) =>
        line(
          index,
          "",
          <>
            {mark}
            <span>
              <b>{name}</b>
              {detail !== undefined && <span className="suggestion-detail">{detail}</span>}
            </span>
          </>,
          key,
        ),
      )}
      {fresh && line(options.length, "fresh", fresh.words)}
    </div>
  );
}
