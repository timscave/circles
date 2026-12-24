import { useState } from "react";
import { Button } from "../../parts/Button";
import { type Fact, Facts } from "../../parts/Card";
import { useOneInPlace } from "../../parts/InPlace";
import { Section } from "../../parts/Section";
import { Select } from "../../parts/Select";
import { FactForm } from "../../profile/FactForm";
import { FactLine } from "../../profile/FactLine";
import { factRow } from "../../profile/factRow";
import type { FactView, PersonView } from "../../store";
import { BirthdayForm } from "./BirthdayForm";

const KINDS = [
  { id: "family", name: "Family" },
  { id: "interest", name: "Interest" },
  { id: "good_to_know", name: "Good to know" },
  { id: "birthday", name: "Birthday" },
] as const;
type Kind = (typeof KINDS)[number]["id"];

interface AddPersonalProps {
  readonly person: PersonView;
  readonly onClose: () => void;
}

/** One of the four, chosen in the form that adds it. There is one birthday. */
function AddPersonal({ person: { id, profile }, onClose }: AddPersonalProps) {
  const [kind, setKind] = useState<Kind>("family");
  const kinds = KINDS.filter((one) => one.id !== "birthday" || !profile.birthday);
  const what = <Select label="What" value={kind} onChange={setKind} options={kinds} />;
  if (kind === "birthday") {
    return (
      <BirthdayForm person={id} onClose={onClose}>
        {what}
      </BirthdayForm>
    );
  }
  const label = KINDS.find((one) => one.id === kind)?.name ?? "";
  return (
    <FactForm owner={{ person: id }} kind={kind} label={label} onClose={onClose}>
      {what}
    </FactForm>
  );
}

/** What is good to know, under what each line is about when it says so. */
function byLabel(facts: readonly FactView[]): readonly [string, readonly FactView[]][] {
  const rows = new Map<string, FactView[]>();
  for (const fact of facts) {
    const label = fact.label || "Good to know";
    rows.set(label, [...(rows.get(label) ?? []), fact]);
  }
  return [...rows];
}

/** The number of the birthday among the entries, which begin at 1. */
const BIRTHDAY = 0;

/** The birthday, the family, what they like, and what is good to know. */
export function PersonalSection({ person }: { readonly person: PersonView }) {
  const { birthday, family, interests, good_to_know } = person.profile;
  const place = useOneInPlace();
  const { open, opener, close } = place;
  const shared = { owner: { person: person.id }, place };
  const rows: readonly (Fact | false)[] = [
    !!birthday && {
      label: "Birthday",
      ...(open === BIRTHDAY
        ? { form: <BirthdayForm person={person.id} birthday={birthday.on} onClose={close} /> }
        : { value: <FactLine look="line" fact={birthday} opener={opener(BIRTHDAY)} /> }),
    },
    family.length > 0 && factRow({ ...shared, kind: "family", label: "Family", facts: family }),
    interests.length > 0 &&
      factRow({
        ...shared,
        kind: "interest",
        label: "Interests",
        one: "Interest",
        facts: interests,
        inWords: true,
      }),
    ...byLabel(good_to_know).map(([label, facts]) =>
      factRow({ ...shared, kind: "good_to_know", label, facts }),
    ),
  ];
  const facts = rows.filter((row) => row !== false);
  return (
    <Section
      title="Personal"
      action={
        <Button small aria-label="Add something personal" {...opener("add")}>
          Add
        </Button>
      }
    >
      {open === "add" && <AddPersonal person={person} onClose={close} />}
      {facts.length > 0 && <Facts facts={facts} />}
      {facts.length === 0 && open !== "add" && <p className="section-empty">Nothing yet.</p>}
    </Section>
  );
}
