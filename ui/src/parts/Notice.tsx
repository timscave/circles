import { useEffect, useState } from "react";
import { IconButton } from "./Button";
import { classes } from "./classes";
import "./Notice.css";

interface NoticeProps {
  /** What was done, or what went wrong. */
  readonly message: string;
  /** After something went wrong: what to do next. */
  readonly next?: string | undefined;
  readonly refused?: boolean;
  /** Called by the cross, and after a few seconds when nothing went wrong. */
  readonly onDismiss: () => void;
}

const STAYS = 6000;

/**
 * At the bottom of the page, inside a `status` that is always there. What went wrong stays until it is closed. The rest goes by itself, but
 * not while the pointer or the focus is on it. Give each its own `key`, so that it has its own time.
 */
export function Notice({ message, next, refused = false, onDismiss }: NoticeProps) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held || refused) return;
    const timer = setTimeout(onDismiss, STAYS);
    return () => clearTimeout(timer);
  }, [held, refused, onDismiss]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only waits while it is looked at
    <div
      className={classes("notice", refused && "refused")}
      role={refused ? "alert" : undefined}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <p>
        <b>{message}</b> {next}
      </p>
      <IconButton icon="close" label="Close" onClick={onDismiss} />
    </div>
  );
}
