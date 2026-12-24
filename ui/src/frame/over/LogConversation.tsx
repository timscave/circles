import { SidePanel } from "../../parts/Form";
import type { OverProps } from "./types";

/** A place for its issue to fill. */
export function LogConversation({ onClose }: OverProps) {
  return (
    <SidePanel
      title="Log a conversation"
      submit="Save"
      disabled
      onClose={onClose}
      onSubmit={() => {}}
    >
      <p>This form is not built yet.</p>
    </SidePanel>
  );
}
