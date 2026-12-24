import { SidePanel } from "../../parts/Form";
import type { OverProps } from "./types";

/** A place for its issue to fill. */
export function StartThread({ onClose }: OverProps) {
  return (
    <SidePanel title="Start a thread" submit="Start" disabled onClose={onClose} onSubmit={() => {}}>
      <p>This form is not built yet.</p>
    </SidePanel>
  );
}
