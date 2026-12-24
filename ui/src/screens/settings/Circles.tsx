import { useEffect, useRef } from "react";
import { Button } from "../../parts/Button";
import { CircleSquare } from "../../parts/CircleName";
import { classes } from "../../parts/classes";
import { CIRCLE_COLOURS } from "../../parts/colours";
import { EmptyState } from "../../parts/EmptyState";
import type { CircleView } from "../../store";
import { CircleForm } from "./CircleForm";

/** The number of the circle that is edited, or the one that is made. */
export type Editing = number | "new" | undefined;

interface CirclesProps {
  readonly circles: readonly CircleView[];
  readonly editing: Editing;
  readonly onEdit: (circle: Editing) => void;
}

/** The circles with their people and their rhythm. Each is edited where it stands. */
export function Circles({ circles, editing, onEdit }: CirclesProps) {
  const lines = useRef<HTMLUListElement>(null);
  const left = useRef<number>(undefined);
  const close = () => onEdit(undefined);
  const isFree = (colour: string) => circles.every((one) => one.colour !== colour);
  // Back to the line, for the next key.
  useEffect(() => {
    if (typeof editing === "number") left.current = editing;
    else if (editing === undefined && left.current !== undefined) {
      lines.current?.querySelector<HTMLElement>(`[data-circle="${left.current}"]`)?.focus();
      left.current = undefined;
    }
  }, [editing]);

  return (
    <div className="circles">
      {circles.length === 0 && editing !== "new" && (
        <EmptyState
          title="You have added no circle yet."
          action={
            <Button look="main" icon="plus" onClick={() => onEdit("new")}>
              Add a circle
            </Button>
          }
        >
          A circle is a group of people with a rhythm: how often you want to talk to each of them.
        </EmptyState>
      )}
      {circles.length > 0 && (
        <p className="circles-head" aria-hidden="true">
          <span />
          <span>Name</span>
          <span className="circles-count">People</span>
          <span>Contact</span>
        </p>
      )}
      <ul ref={lines}>
        {circles.map((circle) => {
          const { id, name, colour, every, people, rhythm } = circle;
          return (
            <li key={id}>
              {editing === id ? (
                <CircleForm
                  start={{ id, name, colour, every: every ?? null, people }}
                  onClose={close}
                />
              ) : (
                <div className="circles-line">
                  <CircleSquare colour={colour} />
                  <b>{name}</b>
                  <span className="circles-count mono">{people}</span>
                  <span className={classes(every ? undefined : "no-rhythm")}>{rhythm}</span>
                  <Button
                    look="quiet"
                    data-circle={id}
                    aria-label={`Edit ${name}`}
                    onClick={() => onEdit(id)}
                  >
                    Edit
                  </Button>
                </div>
              )}
            </li>
          );
        })}
        {editing === "new" && (
          <li>
            <CircleForm
              start={{
                name: "",
                colour: CIRCLE_COLOURS.find(isFree) ?? "slate",
                every: 30,
                people: 0,
              }}
              onClose={close}
            />
          </li>
        )}
      </ul>
    </div>
  );
}
