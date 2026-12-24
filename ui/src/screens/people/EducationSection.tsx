import { useState } from "react";
import { Button } from "../../parts/Button";
import { Facts } from "../../parts/Card";
import { useOneInPlace } from "../../parts/InPlace";
import { Section } from "../../parts/Section";
import { Select } from "../../parts/Select";
import { FactForm } from "../../profile/FactForm";
import { FactLine } from "../../profile/FactLine";
import { factRow } from "../../profile/factRow";
import type { PersonView } from "../../store";
import { EntryForm } from "./EntryForm";
import { EntryLines } from "./EntryLines";

const KINDS = [
  { id: "study", name: "Study" },
  { id: "skill", name: "Skill" },
  { id: "language", name: "Language" },
] as const;

/** One of the three, chosen in the form that adds it. */
function AddEducation({
  person,
  onClose,
}: {
  readonly person: number;
  readonly onClose: () => void;
}) {
  const [kind, setKind] = useState<(typeof KINDS)[number]["id"]>("study");
  const what = <Select label="What" value={kind} onChange={setKind} options={KINDS} />;
  if (kind === "study") {
    return (
      <EntryForm person={person} kind={kind} onClose={onClose}>
        {what}
      </EntryForm>
    );
  }
  const label = kind === "skill" ? "Skill" : "Language";
  return (
    <FactForm owner={{ person }} kind={kind} label={label} onClose={onClose}>
      {what}
    </FactForm>
  );
}

/** What someone studied, what they are good at, and the languages they speak. */
export function EducationSection({ person: { id, profile } }: { readonly person: PersonView }) {
  const { studies, skills, languages } = profile;
  const place = useOneInPlace();
  const { open, opener, close } = place;
  const skill = skills.find(({ entry }) => entry === open);
  const others = skills.filter((one) => one !== skill);
  const isEmpty = studies.length + skills.length + languages.length === 0;
  return (
    <Section
      title="Education and skills"
      ruled={false}
      action={
        <Button small aria-label="Add a study, a skill or a language" {...opener("add")}>
          Add
        </Button>
      }
    >
      {open === "add" && <AddEducation person={id} onClose={close} />}
      {studies.length > 0 && (
        <EntryLines label="Studies" person={id} kind="study" entries={studies} place={place} />
      )}
      {others.length > 0 && (
        <ul className="fact-tags" aria-label="Skills">
          {others.map((one) => (
            <li key={one.entry}>
              <FactLine look="tag" fact={one} opener={opener(one.entry)} />
            </li>
          ))}
        </ul>
      )}
      {skill && (
        <FactForm
          key={skill.entry}
          owner={{ person: id }}
          kind="skill"
          label="Skill"
          fact={skill}
          onClose={close}
        />
      )}
      {languages.length > 0 && (
        <div className="languages">
          <Facts
            facts={[
              factRow({
                owner: { person: id },
                kind: "language",
                label: "Languages",
                one: "Language",
                facts: languages,
                inWords: true,
                place,
              }),
            ]}
          />
        </div>
      )}
      {isEmpty && open !== "add" && <p className="section-empty">Nothing yet.</p>}
    </Section>
  );
}
