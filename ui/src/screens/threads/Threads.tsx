import { useLocation, useNavigate } from "react-router";
import { threadAt } from "../../frame/addresses";
import { PeopleFirst } from "../../frame/PeopleFirst";
import { useOver } from "../../frame/useOver";
import { LinkButton } from "../../parts/Button";
import { EmptyState } from "../../parts/EmptyState";
import { Line, LineLink } from "../../parts/Line";
import { PageHeader } from "../../parts/PageHeader";
import { PeopleLine } from "../../parts/Person";
import { Segmented } from "../../parts/Segmented";
import { VirtualList } from "../../parts/VirtualList";
import { type ThreadLine, type ThreadTab, useRead } from "../../store";
import "./Threads.css";

/** What he is trying to land, and what he was. The tab is in the address: Back comes to the same one. */
export function Threads() {
  const { linkTo } = useOver();
  const navigate = useNavigate();
  const { search } = useLocation();
  const tab: ThreadTab = new URLSearchParams(search).get("tab") === "closed" ? "closed" : "open";
  const { data } = useRead("list_threads", { tab });
  if (!data) return null;

  const { open, closed, threads } = data;
  const start = (
    <LinkButton look="main" icon="plus" {...linkTo("thread")}>
      Start a thread
    </LinkButton>
  );
  if (open + closed === 0) {
    return (
      <>
        <PageHeader title="Threads" />
        <EmptyState
          title="You have started no thread yet."
          action={<PeopleFirst>{start}</PeopleFirst>}
        >
          A thread is one thing you are trying to land that takes several people.
        </EmptyState>
      </>
    );
  }
  return (
    <>
      <PageHeader title="Threads">
        <Segmented
          label="Threads"
          options={[
            { id: "open", name: "Open", count: open },
            { id: "closed", name: "Closed", count: closed },
          ]}
          value={tab}
          onChange={(next) =>
            navigate(
              { search: next === "open" ? "" : `?tab=${next}` },
              { replace: true, preventScrollReset: true },
            )
          }
        />
        {start}
      </PageHeader>
      {threads.length === 0 ? (
        <EmptyState title={tab === "open" ? "No thread is open." : "No thread is closed yet."} />
      ) : (
        <div className="threads">
          <VirtualList label="Threads" items={threads} keyOf={keyOf} line={line} height={67} />
        </div>
      )}
    </>
  );
}

const keyOf = ({ id }: ThreadLine) => id;

const line = ({ id, title, people, people_text, last, open_promises, ended }: ThreadLine) => (
  <Line look="page">
    <div className="thread-line">
      <div>
        <LineLink to={threadAt(id)}>
          <b>{title}</b>
        </LineLink>
        <PeopleLine people={people}>{people_text}</PeopleLine>
      </div>
      <p className="thread-last">
        {ended?.line ||
          (last && (
            <>
              <time>{last.day}</time> {last.who}: {last.text}
            </>
          ))}
      </p>
      <span className="thread-end">
        {ended
          ? ended.text
          : open_promises > 0 && (
              <>
                <b>{open_promises}</b> {open_promises === 1 ? "promise" : "promises"} open
              </>
            )}
      </span>
    </div>
  </Line>
);
