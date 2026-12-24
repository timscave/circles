import { useState } from "react";
import { Button } from "../parts/Button";

interface RemoveButtonProps {
  readonly onRemove: () => void;
  readonly children?: string;
}

/** Removes what a form edits. The first press asks, the second one does it. */
export function RemoveButton({ onRemove, children = "Remove" }: RemoveButtonProps) {
  const [isSure, setSure] = useState(false);
  return (
    <Button look="delete" onClick={() => (isSure ? onRemove() : setSure(true))}>
      {isSure ? "Press again to remove it" : children}
    </Button>
  );
}
