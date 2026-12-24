import { classes } from "./classes";
import "./ThreadTag.css";

interface ThreadTagProps {
  /** The name of the thread, or of the agent that recorded it, or "open". */
  readonly children: string;
  /** Under a line, in the smaller type. */
  readonly small?: boolean;
}

export function ThreadTag({ children, small }: ThreadTagProps) {
  return <span className={classes("thread-tag", "mono", small && "small")}>{children}</span>;
}
