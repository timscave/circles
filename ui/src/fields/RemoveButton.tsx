import { useState } from "react";
import { Button } from "../parts/Button";

interface RemoveButtonProps {
  readonly onRemove: () => void;
  /** `quiet` is grey until it asks, for a form in place. `outline` stands beside other buttons of a line. */
  readonly look?: "delete" | "quiet" | "outline";
  readonly children?: string;
}

/** Removes something. The first press asks, the second one does it, and leaving the button takes the question back. */
export function RemoveButton(props: RemoveButtonProps) {
  const { onRemove, look = "delete", children = "Remove" } = props;
  const [isSure, setSure] = useState(false);
  const isSmall = look === "outline";
  return (
    <Button
      look={isSure && !isSmall ? "delete" : look}
      small={isSmall}
      onClick={() => (isSure ? onRemove() : setSure(true))}
      onBlur={() => setSure(false)}
    >
      {isSure ? (isSmall ? "Press again" : "Press again to remove it") : children}
    </Button>
  );
}
