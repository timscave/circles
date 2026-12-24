import { useState } from "react";
import { Button } from "../parts/Button";

interface RemoveButtonProps {
  readonly onRemove: () => void;
  /** Beside other buttons of a line. */
  readonly small?: boolean;
  readonly children?: string;
}

/** Removes something. The first press asks, the second one does it, and leaving the button takes the question back. */
export function RemoveButton({ onRemove, small, children = "Remove" }: RemoveButtonProps) {
  const [isSure, setSure] = useState(false);
  return (
    <Button
      look={small ? "outline" : "delete"}
      small={small}
      onClick={() => (isSure ? onRemove() : setSure(true))}
      onBlur={() => setSure(false)}
    >
      {isSure ? (small ? "Press again" : "Press again to remove it") : children}
    </Button>
  );
}
