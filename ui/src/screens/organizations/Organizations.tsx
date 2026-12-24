import { organizationAt } from "../../frame/addresses";
import { useKept } from "../../frame/useKept";
import { useOver } from "../../frame/useOver";
import { LinkButton } from "../../parts/Button";
import { EmptyState } from "../../parts/EmptyState";
import { Line, LineLink } from "../../parts/Line";
import { OrganizationMark } from "../../parts/OrganizationMark";
import { PageHeader } from "../../parts/PageHeader";
import { PeopleLine } from "../../parts/Person";
import { SortMenu } from "../../parts/Select";
import { FilterField } from "../../parts/TextField";
import { VirtualList } from "../../parts/VirtualList";
import { type OrganizationLine, type OrganizationList, useRead } from "../../store";
import { SaidLine } from "./SaidLine";
import "./organizations.css";

/** All of them: the list draws only the ones in view. */
const ALL = 5000;
/** How many initials stand before the names. The names say how many more there are. */
const MARKS = 4;
const ORDERS = [
  { id: "last_conversation", name: "Last conversation" },
  { id: "name", name: "Name" },
] as const;

/** Where his people work or studied, one line each. */
export function Organizations() {
  const { linkTo } = useOver();
  const { kept, keep } = useKept();
  const filter = kept("filter");
  const sort = ORDERS.find(({ id }) => id === kept("sort"))?.id ?? "last_conversation";
  const { data } = useRead("list_organizations", { filter, sort, limit: ALL });
  if (!data) return null;

  const add = (
    <LinkButton look="main" icon="plus" {...linkTo("organization")}>
      Add an organization
    </LinkButton>
  );
  if (data.everything === 0) {
    return (
      <>
        <PageHeader title="Organizations" />
        <EmptyState title="You have added no organization yet." action={add} />
      </>
    );
  }
  const typed = filter.trim();
  return (
    <>
      <PageHeader title="Organizations" note={countOf(data)}>
        <FilterField
          label="Filter by name or city"
          value={filter}
          onChange={(text) => keep("filter", text)}
        />
        <SortMenu options={ORDERS} value={sort} onChange={(order) => keep("sort", order)} />
        {add}
      </PageHeader>
      {data.total === 0 ? (
        <EmptyState
          title="Nothing found."
          action={
            <LinkButton icon="plus" {...linkTo("organization", { name: typed })}>
              Add {typed} as an organization
            </LinkButton>
          }
        />
      ) : (
        <div className="organization-list">
          <VirtualList
            label="Organizations"
            items={data.organizations}
            keyOf={keyOf}
            line={line}
            height={62}
          />
        </div>
      )}
    </>
  );
}

/** "17 organizations", or "2 of 17 organizations" when some are left out. */
const countOf = ({ total, everything }: OrganizationList): string => {
  const all = `${everything} ${everything === 1 ? "organization" : "organizations"}`;
  return total === everything ? all : `${total} of ${all}`;
};

const keyOf = ({ id }: OrganizationLine) => id;

const line = (organization: OrganizationLine) => {
  const { id, name, initials, line: what, people, people_text, last, open_threads } = organization;
  return (
    <Line
      look="cell"
      lead={<OrganizationMark initials={initials} />}
      tail={
        <span className="organization-threads">
          {open_threads > 0 && (
            <>
              <b>{open_threads}</b> {open_threads === 1 ? "thread" : "threads"} open
            </>
          )}
        </span>
      }
    >
      <div className="organization-line">
        <div>
          <LineLink to={organizationAt(id)}>
            <b className="organization-name">{name}</b>
          </LineLink>
          <span className="organization-what">{what}</span>
        </div>
        <PeopleLine people={people.slice(0, MARKS)}>{people_text}</PeopleLine>
        {last && <SaidLine day={last.day} who={last.who} text={last.text} />}
      </div>
    </Line>
  );
};
