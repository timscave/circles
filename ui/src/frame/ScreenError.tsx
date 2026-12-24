import { useRouteError } from "react-router";
import { Button } from "../parts/Button";
import { EmptyState } from "../parts/EmptyState";
import { PageHeader } from "../parts/PageHeader";

/** In place of a screen that failed. The sidebar and the keys go on working. */
export function ScreenError() {
  console.error(useRouteError());
  return (
    <>
      <PageHeader title="Something went wrong" />
      <EmptyState
        title="This screen could not be shown."
        action={<Button onClick={() => location.reload()}>Load it again</Button>}
      >
        Nothing in your address book was changed by this.
      </EmptyState>
    </>
  );
}
