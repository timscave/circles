import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link, type LinkProps } from "react-router";
import "./Line.css";

interface LineProps {
  /**
   * `page` is tall and its tint reaches the edge of the page, as on Today: its buttons stand under
   * the words on the right. `inset` has a rounded tint, and the buttons take the place of the words
   * on the right. `cell` stands beside others in a grid.
   */
  readonly look?: "page" | "inset" | "cell";
  /** Before the text: a `Person`, a mark or a `PromiseBox`. */
  readonly lead?: ReactNode;
  /** The words on the right. */
  readonly tail?: ReactNode;
  /** Buttons that show under the pointer, and while the focus is in the line. */
  readonly actions?: ReactNode;
  readonly children: ReactNode;
}

/** One line of a `List` or a `VirtualList`. */
export function Line({ look = "inset", lead, tail, actions, children }: LineProps) {
  return (
    <div data-line="" className={`line line-${look}`}>
      {lead && <div className="line-lead">{lead}</div>}
      <div className="line-body">{children}</div>
      {tail && <div className="line-tail">{tail}</div>}
      {actions && <div className="line-actions">{actions}</div>}
    </div>
  );
}

/** The name in a line. The whole line leads where it does, and the arrow keys go from one to the next. */
export function LineLink({ children, ...link }: Omit<LinkProps, "className">) {
  return (
    <Link {...link} className="line-link" data-line-link="">
      {children}
    </Link>
  );
}

/** The same for a line that becomes a form where it stands. */
export function LineButton(props: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className">) {
  return <button type="button" {...props} className="line-link" data-line-link="" />;
}
