import type { ReactNode } from "react";
import "./EmptyState.css";

interface EmptyStateProps {
  /** One plain sentence: "You know nobody here yet." */
  readonly title: string;
  /** What would fill it, when that is not plain from the button. */
  readonly children?: ReactNode;
  /** The button that adds the first one. */
  readonly action?: ReactNode;
}

/** In the place of a list with nothing in it. */
export function EmptyState({ title, children, action }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <b>{title}</b>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
