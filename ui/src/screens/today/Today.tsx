import { EmptyState } from "../../parts/EmptyState";
import { PageHeader } from "../../parts/PageHeader";
import { useRead } from "../../store";

/** A place for its issue to fill. */
export function Today() {
  const { data } = useRead("get_today", {});
  if (!data) return null;
  const { to_contact: count } = data.counts;
  return (
    <>
      <PageHeader title="Today" note={data.day} />
      <EmptyState title={`${count} ${count === 1 ? "person" : "people"} to contact.`} />
    </>
  );
}
