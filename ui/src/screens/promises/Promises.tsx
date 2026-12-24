import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { personAt } from "../../frame/addresses";
import { PeopleFirst } from "../../frame/PeopleFirst";
import { useOver } from "../../frame/useOver";
import { MoreButton } from "../../lines/MoreButton";
import { PromiseLine } from "../../lines/PromiseLine";
import { Button, LinkButton } from "../../parts/Button";
import { EmptyState } from "../../parts/EmptyState";
import { PageHeader } from "../../parts/PageHeader";
import { Section } from "../../parts/Section";
import { Segmented } from "../../parts/Segmented";
import { VirtualList } from "../../parts/VirtualList";
import {
  type Owes,
  type PromiseTab,
  type PromiseView,
  useRead,
  useToday,
  useWrite,
} from "../../store";
import "./Promises.css";

/** All the open ones: there are few. The rules take no more at once. */
const ALL = 5000;
/** How many of the kept ones are asked for, and how many more each time. */
const SOME = 50;

/** What he owes and what is owed to him. The tab is in the address: Back comes to the same one. */
export function Promises() {
  const { linkTo } = useOver();
  const navigate = useNavigate();
  const { search } = useLocation();
  const tab: PromiseTab = new URLSearchParams(search).get("tab") === "kept" ? "kept" : "open";
  const { data } = useRead("list_promises", { limit: 0 });
  if (!data) return null;

  const { open, kept } = data;
  const add = (
    <LinkButton look="main" icon="plus" {...linkTo("promise")}>
      Add a promise
    </LinkButton>
  );
  if (open + kept === 0) {
    return (
      <>
        <PageHeader title="Promises" />
        <EmptyState
          title="No promise is written down yet."
          action={<PeopleFirst>{add}</PeopleFirst>}
        >
          What you owe people and what they owe you stands here, the soonest first.
        </EmptyState>
      </>
    );
  }
  return (
    <>
      <PageHeader title="Promises">
        <Segmented
          label="Which promises"
          options={[
            { id: "open", name: "Open", count: open },
            { id: "kept", name: "Kept", count: kept },
          ]}
          value={tab}
          onChange={(next) =>
            navigate(
              { search: next === "open" ? "" : `?tab=${next}` },
              { replace: true, preventScrollReset: true },
            )
          }
        />
        {add}
      </PageHeader>
      <div className="promise-sides">
        <Side key={`you ${tab}`} title="You promised" owes="you" tab={tab} />
        <Side key={`them ${tab}`} title="Promised to you" owes="them" tab={tab} />
      </div>
    </>
  );
}

const NONE = {
  you: { open: "You owe nobody anything.", kept: "You have kept none yet." },
  them: { open: "Nobody owes you anything.", kept: "None was kept yet." },
} as const;

interface SideProps {
  readonly title: string;
  readonly owes: Owes;
  readonly tab: PromiseTab;
}

function Side({ title, owes, tab }: SideProps) {
  const [limit, setLimit] = useState(tab === "open" ? ALL : SOME);
  const { data } = useRead("list_promises", { tab, owes, limit });
  if (!data) return null;
  const [promises, total] =
    owes === "you"
      ? [data.you_promised, data.you_promised_total]
      : [data.promised_to_you, data.promised_to_you_total];
  const rest = total - promises.length;
  return (
    <Section title={title} count={total}>
      {total === 0 ? (
        <p className="promise-none">{NONE[owes][tab]}</p>
      ) : (
        <VirtualList label={title} items={promises} keyOf={idOf} line={line} height={60} />
      )}
      {rest > 0 && (
        <MoreButton onMore={() => setLimit(limit + SOME)}>
          {`Show ${Math.min(rest, SOME)} older`}
        </MoreButton>
      )}
    </Section>
  );
}

const idOf = ({ id }: PromiseView) => id;
const line = (promise: PromiseView) => <OnePromise promise={promise} />;

function OnePromise({ promise }: { readonly promise: PromiseView }) {
  const { people, state } = promise;
  const [first] = people;
  return (
    <PromiseLine
      full
      promise={promise}
      to={first && personAt(first.id)}
      actions={state !== "kept" && <Actions promise={promise} />}
    />
  );
}

function Actions({ promise: { id, what, due, state } }: { readonly promise: PromiseView }) {
  const { linkTo } = useOver();
  const run = useWrite();
  const today = useToday();
  // A kept one is opened again by its box. The box of one that was let go keeps it.
  if (state === "let_go") {
    return (
      <Button
        small
        aria-label={`Open it again: ${what}`}
        onClick={() => run("reopen_promise", { promise: id })}
      >
        Open it again
      </Button>
    );
  }
  return (
    <>
      <LinkButton
        small
        aria-label={`Change the date: ${what}`}
        {...linkTo("promise", { edit: id, on: due ?? today })}
      >
        Change the date
      </LinkButton>
      <Button
        small
        aria-label={`Let it go: ${what}`}
        onClick={() => run("let_go_promise", { promise: id })}
      >
        Let it go
      </Button>
    </>
  );
}
