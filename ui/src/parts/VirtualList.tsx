import {
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  memo,
  type ReactNode,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { isPlain, keepOneTabStop, linksIn, moveBy } from "./roving";
import "./VirtualList.css";

/** Drawn past each edge, in pixels, so that a quick scroll has something to show. */
const SPARE = 240;
/** What is taken to be in view until the browser has said. */
const FIRST_HEIGHT = 800;

interface VirtualListProps<Item> {
  /** Its name for a screen reader. */
  readonly label: string;
  readonly items: readonly Item[];
  readonly keyOf: (item: Item) => string | number;
  /** Draws an item, as one `Line`. Give the same function each time: it says what is drawn again. */
  readonly line: (item: Item) => ReactNode;
  /** How high a line is, or about: each is measured once it is drawn. */
  readonly height: number;
  /** How many stand beside each other. */
  readonly columns?: number;
}

/** The last row that starts at or above `top`. `tops` ends with the height of the whole. */
export function rowAt(tops: Float64Array, top: number): number {
  let low = 0;
  let high = Math.max(0, tops.length - 2);
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if ((tops[middle] ?? 0) <= top) low = middle;
    else high = middle - 1;
  }
  return low;
}

interface DrawnProps {
  readonly item: unknown;
  readonly line: (item: never) => ReactNode;
}

/** What stands in a line. It is kept while its item is, wherever a filter or a sort moves it. */
const Drawn = memo(({ item, line }: DrawnProps) => line(item as never));

const scrollerOf = (element: Element): Element => {
  for (let at = element.parentElement; at; at = at.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  }
  return document.documentElement;
};

function AllLines<Item>(props: VirtualListProps<Item>) {
  const { label, items, keyOf, line, height: guess, columns = 1 } = props;
  const list = useRef<HTMLUListElement>(null);
  /** `top` and `bottom` are what is in view of the list, which can begin low in the window. */
  const [view, setView] = useState({
    top: 0,
    bottom: FIRST_HEIGHT,
    height: FIRST_HEIGHT,
    width: 0,
  });
  const [measured, setMeasured] = useState<ReadonlyMap<string | number, number>>(new Map());
  /** The line in the tab order. It is always drawn, so scrolling away never loses the focus. */
  const [stop, setStop] = useState(0);
  const [moved, setMoved] = useState(0);
  const hasFocus = useRef(false);

  const rows = Math.ceil(items.length / columns);
  const tops = useMemo(() => {
    const all = new Float64Array(rows + 1);
    for (let row = 0; row < rows; row += 1) {
      let tallest = 0;
      for (const item of items.slice(row * columns, (row + 1) * columns)) {
        tallest = Math.max(tallest, measured.get(keyOf(item)) ?? guess);
      }
      all[row + 1] = (all[row] ?? 0) + tallest;
    }
    return all;
  }, [items, rows, columns, measured, keyOf, guess]);

  useLayoutEffect(() => {
    if (!list.current) return;
    const element = list.current;
    const scroller = scrollerOf(element);
    const isPage = scroller === document.documentElement;
    const look = () => {
      const start = isPage ? 0 : scroller.getBoundingClientRect().top;
      const own = element.getBoundingClientRect();
      const top = Math.max(0, start - own.top);
      const height = scroller.clientHeight || FIRST_HEIGHT;
      const bottom = Math.max(0, start + height - own.top);
      setView((before) => {
        const moved = Math.max(Math.abs(before.top - top), Math.abs(before.bottom - bottom));
        const isSame = before.height === height && before.width === own.width;
        return moved < SPARE / 2 && isSame ? before : { top, bottom, height, width: own.width };
      });
    };
    look();
    const target = isPage ? window : scroller;
    target.addEventListener("scroll", look, { passive: true });
    const watch = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(look);
    watch?.observe(element);
    // The list also moves when something above it opens or closes, and what is around both tells.
    for (let at = element.parentElement; at; at = at === scroller ? null : at.parentElement) {
      watch?.observe(at);
    }
    return () => {
      target.removeEventListener("scroll", look);
      watch?.disconnect();
    };
  }, []);

  const firstRow = rowAt(tops, Math.max(0, view.top - SPARE));
  const lastRow = rowAt(tops, view.bottom + SPARE);
  const first = firstRow * columns;
  const end = Math.min(items.length, (lastRow + 1) * columns);
  const at = Math.min(stop, Math.max(0, items.length - 1));
  /** The line of the tab order when it is out of view. */
  const apart = items.length > 0 && (at < first || at >= end) ? at : undefined;

  // Kept while the same lines are in view, so that a key that only moves the focus draws nothing.
  const lines = useMemo(() => {
    const drawn = Array.from({ length: Math.max(0, end - first) }, (_, index) => first + index);
    if (apart !== undefined) drawn.push(apart);
    drawn.sort((a, b) => a - b);
    return drawn.map((index) => {
      const item = items[index];
      if (item === undefined) return null;
      const style = {
        top: tops[Math.floor(index / columns)],
        "--column": index % columns,
      } as CSSProperties;
      return (
        <li
          key={keyOf(item)}
          data-index={index}
          aria-setsize={items.length}
          aria-posinset={index + 1}
          style={style}
        >
          <Drawn item={item} line={line} />
        </li>
      );
    });
  }, [first, end, apart, items, tops, columns, keyOf, line]);

  // What was drawn is measured. When lines above the view turn out taller or shorter, the page
  // scrolls by as much, so that what is being read stays where it is.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a line changes its height with the width
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const drawnLines = element.querySelectorAll<HTMLElement>(":scope > li");
    const measure = () => {
      const changed = new Map<string | number, number>();
      let above = 0;
      for (const drawn of drawnLines) {
        const index = Number(drawn.dataset.index);
        const item = items[index];
        if (item === undefined) continue;
        const height = drawn.getBoundingClientRect().height;
        const before = measured.get(keyOf(item)) ?? guess;
        if (height === 0 || Math.abs(height - before) < 0.05) continue;
        changed.set(keyOf(item), height);
        const row = Math.floor(index / columns);
        if (index % columns === 0 && (tops[row + 1] ?? 0) <= view.top) above += height - before;
      }
      if (changed.size === 0) return;
      setMeasured((all) => new Map([...all, ...changed]));
      if (above !== 0) scrollerOf(element).scrollTop += above;
    };
    measure();
    // A line may draw itself again, with a longer text.
    const watch = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    for (const drawn of drawnLines) watch?.observe(drawn);
    return () => watch?.disconnect();
  }, [lines, view.width]);

  const linkAt = (index: number) => {
    const drawn = list.current?.querySelector(`[data-index="${index}"]`);
    return drawn ? linksIn(drawn)[0] : undefined;
  };

  // What had the focus may have gone away: then the line that took its place has it.
  useLayoutEffect(() => {
    if (!list.current) return;
    keepOneTabStop(linksIn(list.current), linkAt(at));
    if (hasFocus.current && document.activeElement === document.body) {
      linkAt(at)?.focus({ preventScroll: true });
    }
  });

  // After a key moved, the line it moved to is drawn and takes the focus.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a key moves the focus
  useLayoutEffect(() => {
    if (moved === 0) return;
    const link = linkAt(at);
    link?.focus({ preventScroll: true });
    link?.closest("li")?.scrollIntoView?.({ block: "nearest" });
  }, [moved]);

  const indexOf = (target: EventTarget): number | undefined => {
    const index = (target as Element).closest<HTMLElement>("[data-index]")?.dataset.index;
    return index === undefined ? undefined : Number(index);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const from = indexOf(event.target);
    if (from === undefined || !isPlain(event)) return;
    const page = columns * Math.max(1, Math.floor(view.height / guess) - 2);
    const to =
      event.key === "PageDown"
        ? Math.min(from + page, items.length - 1)
        : event.key === "PageUp"
          ? Math.max(from - page, 0)
          : moveBy(event.key, from, items.length, columns);
    if (to === undefined) return;
    event.preventDefault();
    setStop(to);
    setMoved((count) => count + 1);
  };

  const onFocus = (event: FocusEvent) => {
    const index = indexOf(event.target);
    if (index !== undefined) setStop(index);
    hasFocus.current = true;
  };

  const style = { height: tops[rows], "--columns": columns } as CSSProperties;
  return (
    <ul
      ref={list}
      aria-label={label}
      className="virtual-list"
      style={style}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onBlur={() => {
        hasFocus.current = false;
      }}
    >
      {lines}
    </ul>
  );
}

/**
 * A list that can be long, in a part of the page that scrolls: only the lines in view are drawn. Up,
 * Down, Page Up, Page Down, Home and End walk it, and Left and Right too when it has columns.
 */
export const VirtualList = memo(AllLines) as typeof AllLines;
