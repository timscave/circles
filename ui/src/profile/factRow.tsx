import { Fragment } from "react";
import type { Fact } from "../parts/Card";
import type { OpenPlace } from "../parts/InPlace";
import type { FactKind, FactView } from "../store";
import { FactForm } from "./FactForm";
import { FactLine } from "./FactLine";
import type { Owner } from "./owner";

interface FactRowProps {
  readonly owner: Owner;
  readonly kind: FactKind;
  /** Of the row: "Interests". */
  readonly label: string;
  /** Of the field of one of them, when it is another word: "Interest". */
  readonly one?: string;
  readonly facts: readonly FactView[];
  /** Words follow each other after commas. Without it each fact has a line of its own. */
  readonly inWords?: boolean;
  readonly place: OpenPlace;
}

/** What is good to know, under what each line is about when it says so. */
export function byLabel(facts: readonly FactView[]): readonly [string, readonly FactView[]][] {
  const rows = new Map<string, FactView[]>();
  for (const fact of facts) {
    const label = fact.label || "Good to know";
    rows.set(label, [...(rows.get(label) ?? []), fact]);
  }
  return [...rows];
}

/** The facts of one kind as a row of `Facts`. The one that is pressed becomes a form under the others. */
export function factRow(props: FactRowProps): Fact {
  const { owner, kind, label, one = label, facts, inWords = false, place } = props;
  const changed = facts.find(({ entry }) => entry === place.open);
  const others = facts.filter((fact) => fact !== changed);
  return {
    label,
    value:
      others.length > 0 &&
      others.map((fact, at) => (
        <Fragment key={fact.entry}>
          {inWords && at > 0 && ", "}
          <FactLine
            look={inWords ? "word" : "line"}
            fact={fact}
            opener={place.opener(fact.entry)}
          />
        </Fragment>
      )),
    form: changed && (
      <FactForm
        key={changed.entry}
        owner={owner}
        kind={kind}
        label={one}
        fact={changed}
        onClose={place.close}
      />
    ),
  };
}
