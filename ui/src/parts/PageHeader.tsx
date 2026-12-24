import type { ReactNode } from "react";
import { CircleSquare } from "./CircleName";
import type { CircleColour } from "./colours";
import "./PageHeader.css";

interface PageHeaderProps {
  readonly title: string;
  /** For a screen that shows one circle. */
  readonly colour?: CircleColour;
  /** After the title, in small type: a date or a count. */
  readonly note?: string;
  /** Right after the note, such as the arrows of the calendar. */
  readonly beside?: ReactNode;
  /** The counts of Today, on the right. */
  readonly figures?: readonly { readonly count: number; readonly words: string }[];
  /** On the right: the filter, the sort, the buttons. */
  readonly children?: ReactNode;
}

/** The top of a screen. */
export function PageHeader(props: PageHeaderProps) {
  const { title, colour, note, beside, figures, children } = props;
  return (
    <header className="page-header">
      {colour && <CircleSquare colour={colour} size={14} />}
      <h1>{title}</h1>
      {note !== undefined && <span className="page-header-note mono">{note}</span>}
      {beside}
      {figures && (
        <p className="page-header-figures">
          {figures.map(({ count, words }) => (
            <span key={words}>
              <b className="mono">{count}</b> {words}
            </span>
          ))}
        </p>
      )}
      {children && <div className="page-header-tools">{children}</div>}
    </header>
  );
}
