import { EmptyState } from "../../parts/EmptyState";
import { Modal } from "../../parts/Modal";
import type { OverProps } from "./types";

/** A place for its issue to fill. */
export function Search({ onClose }: OverProps) {
  return (
    <Modal look="box" label="Search" onClose={onClose}>
      <EmptyState title="Search is not built yet." />
    </Modal>
  );
}
