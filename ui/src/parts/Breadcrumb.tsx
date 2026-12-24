import { TextLink } from "./Button";
import "./Breadcrumb.css";

export interface BreadcrumbProps {
  /** From the screen down to this page, which has no address. */
  readonly trail: readonly { readonly name: string; readonly to?: string }[];
}

/** Where a page is: "People / Music / Lea Petit". */
export function Breadcrumb({ trail }: BreadcrumbProps) {
  return (
    <nav className="breadcrumb mono" aria-label="Where you are">
      <ol>
        {trail.map(({ name, to }) => (
          <li key={name} aria-current={to === undefined ? "page" : undefined}>
            {to === undefined ? name : <TextLink to={to}>{name}</TextLink>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
