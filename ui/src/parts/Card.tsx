import type { ReactNode } from "react";
import "./Card.css";

/** The one card of a page: a person's, an organization's or a thread's. */
export function Card({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <aside className="card" aria-label={label}>
      {children}
    </aside>
  );
}

interface CardHeadProps {
  /** A `Person` or an `OrganizationMark`. */
  readonly mark: ReactNode;
  readonly name: string;
  /** The role and the circles, or the sector and the city. */
  readonly children?: ReactNode;
}

export function CardHead({ mark, name, children }: CardHeadProps) {
  return (
    <header className="card-head">
      {mark}
      <div>
        <h1>{name}</h1>
        {children && <p>{children}</p>}
      </div>
    </header>
  );
}

export interface CardDate {
  /** "Next contact". */
  readonly label: string;
  /** "Thu 24 Dec". */
  readonly value: string;
  /** Right after it, lighter: "10:00". */
  readonly detail?: string;
  /** Under it. */
  readonly note?: string;
  /** A small button on the right. */
  readonly action?: ReactNode;
}

/** Last talked, next contact and the rhythm, the large ones on a card. */
export function CardDates({ dates }: { readonly dates: readonly CardDate[] }) {
  return (
    <dl className="card-dates">
      {dates.map(({ label, value, detail, note, action }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <span>
              <b>{value}</b>
              {detail !== undefined && <em> {detail}</em>}
            </span>
            {action}
            {note !== undefined && <span className="card-date-note">{note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface Fact {
  readonly label: string;
  readonly value: ReactNode;
}

/** Lines of a label and what it is: the contact details on a card, the personal part of a profile. */
export function Facts({ facts }: { readonly facts: readonly Fact[] }) {
  return (
    <dl className="facts">
      {facts.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
