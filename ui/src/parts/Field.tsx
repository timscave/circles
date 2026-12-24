import type { ReactNode } from "react";
import { classes } from "./classes";
import "./Field.css";

/** What every field has. */
export interface FieldProps {
  readonly label: string;
  /** Says "optional" after the label. */
  readonly optional?: boolean;
  /** What is wrong with it, in a sentence. */
  readonly error?: string;
  /** The field that has the focus when its panel opens. */
  readonly autoFocus?: boolean;
}

interface LabelledProps extends Pick<FieldProps, "label" | "optional" | "error"> {
  /** The `id` of the field. A group of fields has none, and is named by the `id` of its label. */
  readonly htmlFor?: string;
  readonly labelId?: string;
  readonly children: ReactNode;
}

/** A label over a field. The text of `error` is read with it. */
export function Labelled(props: LabelledProps) {
  const { label, optional, error, htmlFor, labelId, children } = props;
  const words = (
    <>
      {label}
      {optional && <span className="optional"> optional</span>}
    </>
  );
  return (
    <div className="labelled">
      {htmlFor === undefined ? (
        <span id={labelId} className="label">
          {words}
        </span>
      ) : (
        <label htmlFor={htmlFor} className="label">
          {words}
        </label>
      )}
      {children}
      {error !== undefined && (
        <span id={`${htmlFor ?? labelId}-error`} className="field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

/** The attributes of a field with its error, and of the one that starts with the focus. */
export const fieldAttributes = (id: string, { error, autoFocus }: Partial<FieldProps>) => ({
  id,
  "aria-invalid": error !== undefined || undefined,
  "aria-describedby": error !== undefined ? `${id}-error` : undefined,
  "data-autofocus": autoFocus || undefined,
  autoComplete: "off",
});

/** The box around what is typed. */
export function FieldBox({ look, children }: { look?: string; children: ReactNode }) {
  return <span className={classes("field", look)}>{children}</span>;
}
