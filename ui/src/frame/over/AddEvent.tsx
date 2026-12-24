import { SidePanel } from "../../parts/Form";
import type { OverProps } from "./types";

/** A place for its issue to fill. */
export function AddEvent({ onClose }: OverProps) {
  return (
    <SidePanel title="Add an event" submit="Add" disabled onClose={onClose} onSubmit={() => {}}>
      <p>This form is not built yet.</p>
    </SidePanel>
  );
}
