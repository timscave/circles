import { Button } from "../../parts/Button";
import { CircleSquare } from "../../parts/CircleName";
import { classes } from "../../parts/classes";
import { CIRCLE_COLOURS } from "../../parts/colours";
import { EmptyState } from "../../parts/EmptyState";
import type { OpenPlace } from "../../parts/InPlace";
import { List } from "../../parts/List";
import type { CircleView } from "../../store";
import { CircleForm } from "./CircleForm";

interface CirclesProps {
  readonly circles: readonly CircleView[];
  readonly place: OpenPlace;
}

/** The circles with their people and their rhythm. Each is edited where it stands. */
export function Circles({ circles, place: { open, opener, close } }: CirclesProps) {
  const isFree = (colour: string) => circles.every((one) => one.colour !== colour);
  return (
    <div className="circles">
      {circles.length === 0 && open !== "add" && (
        <EmptyState
          title="You have added no circle yet."
          action={
            <Button look="main" icon="plus" {...opener("add")}>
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
      <List label="Circles">
        {circles.map(({ id, name, colour, every, people, rhythm }) =>
          open === id ? (
            <CircleForm
              key={id}
              start={{ id, name, colour, every: every ?? null, people }}
              onClose={close}
            />
          ) : (
            <div key={id} className="circles-line" data-line="">
              <CircleSquare colour={colour} />
              <b>{name}</b>
              <span className="circles-count mono">{people}</span>
              <span className={classes(every ? undefined : "no-rhythm")}>{rhythm}</span>
              <Button look="quiet" data-line-link="" aria-label={`Edit ${name}`} {...opener(id)}>
                Edit
              </Button>
            </div>
          ),
        )}
        {open === "add" && (
          <CircleForm
            start={{
              name: "",
              colour: CIRCLE_COLOURS.find(isFree) ?? "slate",
              every: 30,
              people: 0,
            }}
            onClose={close}
          />
        )}
      </List>
    </div>
  );
}
