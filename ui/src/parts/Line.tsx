import {
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactNode,
  use,
} from "react";
import { Link, type LinkProps, type Path, UNSAFE_NavigationContext } from "react-router";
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

/** The address of a page, or what `linkTo` gives for something that opens over the screen. */
type LineLinkProps =
  | (Omit<PageLinkProps, "className"> & {
      readonly [Option in "replace" | "state" | "preventScrollReset"]?: never;
    })
  | (Omit<LinkProps, "className" | "to"> & { readonly to: Partial<Path> });

/** The name in a line. The whole line leads where it does, and the arrow keys go from one to the next. */
export function LineLink({ to, ...link }: LineLinkProps) {
  const line = { ...link, className: "line-link", "data-line-link": "" };
  return typeof to === "string" ? <PageLink to={to} {...line} /> : <Link to={to} {...line} />;
}

type PageLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { readonly to: string };

/**
 * A link to the whole address of a page. `Link` is drawn again whenever the address changes, which is
 * at every letter of a filter, and a list has many. What this one reads stays the same.
 */
function PageLink({ to, ...link }: PageLinkProps) {
  const { navigator } = use(UNSAFE_NavigationContext);
  const go = (event: MouseEvent) => {
    // With a key or another button the browser opens it elsewhere.
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigator.push(to);
  };
  return <a {...link} href={navigator.createHref(to)} onClick={go} />;
}

/** The same for a line that becomes a form where it stands. */
export function LineButton(props: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className">) {
  return <button type="button" {...props} className="line-link" data-line-link="" />;
}
