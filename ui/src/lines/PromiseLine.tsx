import type { ReactNode } from "react";
import type { LinkProps } from "react-router";
import { useOver } from "../frame/useOver";
import { PromiseBox } from "../parts/Checkbox";
import { classes } from "../parts/classes";
import { Line, LineLink } from "../parts/Line";
import { PeopleLine } from "../parts/Person";
import { ThreadTag } from "../parts/ThreadTag";
import { type PromiseView, useWrite } from "../store";
import { namesOf } from "./namesOf";
import "./lines.css";

interface PromiseLineProps {
  readonly promise: PromiseView;
  /** Under it: who promised, unless the screen says it in another way. */
  readonly children?: ReactNode;
  /** Where it leads. To the form that edits it when nothing is said. */
  readonly to?: LinkProps["to"];
  /** Buttons under the pointer. */
  readonly actions?: ReactNode;
  /** In a narrow column: "next talk" for "when you next talk". */
  readonly short?: boolean;
  /** On the screen of the promises: the initials and names, and how long there is under the day. */
  readonly full?: boolean;
}

/** The day it is due, in blue when that is today and in rust when it is past. */
export function DueWords({ promise, short }: Pick<PromiseLineProps, "promise" | "short">) {
  const { by, closed, late, delay, due } = promise;
  if (short && !due && !closed) return <span className="due mono">next talk</span>;
  const tone = late ? "late" : delay === "today" ? "today" : due ? "dated" : undefined;
  return <span className={classes("due mono", closed ? undefined : tone)}>{closed ?? by}</span>;
}

function DueAndDelay({ promise }: { readonly promise: PromiseView }) {
  const { by, closed, late, delay } = promise;
  const tone = late ? "late" : delay === "today" && "today";
  return (
    <span className="due-delay">
      <span className="due mono">{closed ?? by}</span>
      {delay && <b className={classes("delay", tone)}>{delay}</b>}
    </span>
  );
}

/** One promise. Its box keeps it, and opens a kept one again. */
export function PromiseLine({ promise, children, to, actions, short, full }: PromiseLineProps) {
  const { id, what, state, people, who, via } = promise;
  const run = useWrite();
  const { linkTo } = useOver();
  const keep = (kept: boolean) => run(kept ? "keep_promise" : "reopen_promise", { promise: id });
  return (
    <Line
      lead={
        <PromiseBox label={what} state={state === "let_go" ? "let go" : state} onChange={keep} />
      }
      tail={full ? <DueAndDelay promise={promise} /> : <DueWords promise={promise} short={short} />}
      actions={actions}
    >
      <LineLink {...(to === undefined ? linkTo("promise", { edit: id }) : { to })}>
        <b
          className={classes(
            "promise-what",
            state !== "open" && "closed",
            state === "let_go" && "let-go",
          )}
        >
          {what}
        </b>
      </LineLink>
      {full ? (
        <span className="promise-people">
          <PeopleLine people={people}>{namesOf(people)}</PeopleLine>
          {via && <ThreadTag small>{via}</ThreadTag>}
        </span>
      ) : (
        <span className="promise-who">
          {children ?? who}
          {via && <span className="via"> via {via}</span>}
        </span>
      )}
    </Line>
  );
}
