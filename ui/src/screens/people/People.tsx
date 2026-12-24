import { useRef, useState } from "react";
import { Navigate, useLocation } from "react-router";
import { personAt } from "../../frame/addresses";
import { useKept } from "../../frame/useKept";
import { useOver } from "../../frame/useOver";
import { Breadcrumb } from "../../parts/Breadcrumb";
import { Button, LinkButton } from "../../parts/Button";
import { classes } from "../../parts/classes";
import { EmptyState } from "../../parts/EmptyState";
import { Line, LineLink } from "../../parts/Line";
import { PageHeader } from "../../parts/PageHeader";
import { Person } from "../../parts/Person";
import { SortMenu } from "../../parts/Select";
import { FilterField } from "../../parts/TextField";
import { VirtualList } from "../../parts/VirtualList";
import { type NextView, type PeopleList, type PersonLine, useRead } from "../../store";
import { CircleRhythm } from "./CircleRhythm";
import "./People.css";

const PEOPLE = "/people";
/** Everyone: the list draws only the ones in view. */
const ALL = 5000;
const ORDERS = [
  { id: "last_conversation", name: "Last conversation" },
  { id: "name", name: "Name" },
  { id: "next_contact", name: "Next contact" },
] as const;

/** Everyone, or the people of the circle in the address. */
export function People() {
  const { search } = useLocation();
  const circle = new URLSearchParams(search).get("circle");
  return circle === null ? <Everyone /> : <OneCircle key={circle} id={Number(circle)} />;
}

function Everyone() {
  const { linkTo } = useOver();
  const [filter, setFilter] = useKept("filter");
  const [kept, setSort] = useKept("sort");
  const sort = ORDERS.find(({ id }) => id === kept)?.id ?? "last_conversation";
  const { data } = useRead("list_people", { filter, sort, limit: ALL });
  if (!data) return null;

  if (data.everyone === 0) {
    return (
      <>
        <PageHeader title="People" />
        <EmptyState
          title="You have added nobody yet."
          action={
            <LinkButton look="main" icon="plus" {...linkTo("person")}>
              Add a person
            </LinkButton>
          }
        />
      </>
    );
  }
  const typed = filter.trim();
  return (
    <>
      <PageHeader title="People" note={countOf(data)}>
        <FilterField label="Filter by name or organization" value={filter} onChange={setFilter} />
        <SortMenu options={ORDERS} value={sort} onChange={setSort} />
        <LinkButton look="main" icon="plus" {...linkTo("person")}>
          Add a person
        </LinkButton>
      </PageHeader>
      {data.total === 0 ? (
        <EmptyState
          title="Nothing found."
          action={
            <LinkButton icon="plus" {...linkTo("person", { name: typed })}>
              Add {typed} as a person
            </LinkButton>
          }
        />
      ) : (
        <Grid people={data.people} />
      )}
    </>
  );
}

function OneCircle({ id }: { readonly id: number }) {
  const { linkTo } = useOver();
  const circles = useRead("list_circles", {}).data?.circles;
  const { data } = useRead("list_people", { circle: id, limit: ALL });
  const [isEditing, setEditing] = useState(false);
  const change = useRef<HTMLButtonElement>(null);
  const circle = circles?.find((one) => one.id === id);
  // It was deleted.
  if (!circle || !data) return <Navigate to={PEOPLE} replace />;

  const rhythm = circle.every ? `contact ${circle.rhythm}` : circle.rhythm;
  const add = (
    <LinkButton look="main" icon="plus" {...linkTo("person", { circle: id })}>
      Add a person
    </LinkButton>
  );
  return (
    <>
      <div className="circle-trail">
        <Breadcrumb trail={[{ name: "People", to: PEOPLE }, { name: circle.name }]} />
      </div>
      <PageHeader title={circle.name} colour={circle.colour} note={`${countOf(data)} · ${rhythm}`}>
        <Button ref={change} aria-expanded={isEditing} onClick={() => setEditing(!isEditing)}>
          Change the rhythm
        </Button>
        {data.total > 0 && add}
      </PageHeader>
      {isEditing && (
        <CircleRhythm
          circle={circle}
          onClose={() => {
            setEditing(false);
            change.current?.focus();
          }}
        />
      )}
      {data.total === 0 ? (
        <EmptyState title={`Nobody is in ${circle.name} yet.`} action={add} />
      ) : (
        <Grid people={data.people} />
      )}
    </>
  );
}

/** "42 people", or "8 of 42 people" when some are left out. */
const countOf = ({ total, everyone }: PeopleList): string => {
  const all = `${everyone} ${everyone === 1 ? "person" : "people"}`;
  return total === everyone ? all : `${total} of ${all}`;
};

const keyOf = ({ id }: PersonLine) => id;

function Grid({ people }: Pick<PeopleList, "people">) {
  return (
    <div className="people-grid">
      <VirtualList
        label="People"
        items={people}
        keyOf={keyOf}
        line={cell}
        height={52}
        columns={3}
      />
    </div>
  );
}

const toneOf = ({ late, delay }: NextView) =>
  late > 0 ? "late" : delay === "today" ? "today" : undefined;

const cell = ({ id, name, role, initials, colour, ring, next }: PersonLine) => (
  <Line
    look="cell"
    lead={<Person initials={initials} colour={colour} ring={ring ?? null} size={36} />}
    tail={next && <span className={classes("person-next mono", toneOf(next))}>{next.short}</span>}
  >
    <LineLink to={personAt(id)}>
      <b className="person-name">{name}</b>
    </LineLink>
    <span className="person-role">{role}</span>
  </Line>
);
