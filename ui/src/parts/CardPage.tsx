import type { ReactNode } from "react";
import { Breadcrumb, type BreadcrumbProps } from "./Breadcrumb";
import "./CardPage.css";

interface CardPageProps extends BreadcrumbProps {
  /** The buttons on top, on the right. */
  readonly actions?: ReactNode;
  /** A `Card`. */
  readonly card: ReactNode;
  /** Tabs and sections. */
  readonly children: ReactNode;
}

/** A page with a card on the left: a person's, an organization's or a thread's. */
export function CardPage({ trail, actions, card, children }: CardPageProps) {
  return (
    <>
      <div className="card-page-top">
        <Breadcrumb trail={trail} />
        <div className="card-page-actions">{actions}</div>
      </div>
      <div className="card-page">
        {card}
        <div>{children}</div>
      </div>
    </>
  );
}

/** Sections one under the other. */
export function Stack({ children }: { readonly children: ReactNode }) {
  return <div className="stack">{children}</div>;
}

/** Two sections, or two stacks of them, beside each other. */
export function Columns({ children }: { readonly children: ReactNode }) {
  return <div className="columns">{children}</div>;
}
