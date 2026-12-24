import { Button } from "../../parts/Button";
import { Columns, Stack } from "../../parts/CardPage";
import { useOneInPlace } from "../../parts/InPlace";
import { Section } from "../../parts/Section";
import { AboutText } from "../../profile/AboutText";
import type { PersonView } from "../../store";
import { EducationSection } from "./EducationSection";
import { EntryForm } from "./EntryForm";
import { EntryLines } from "./EntryLines";
import { PersonalSection } from "./PersonalSection";

/** The profile of someone: who they are, what they did and studied, and their life beside it. */
export function AboutTab({ person }: { readonly person: PersonView }) {
  return (
    <Columns>
      <Stack>
        <AboutText owner={{ person: person.id }} about={person.profile.about} ruled={false} />
        <Experience person={person} />
      </Stack>
      <Stack>
        <EducationSection person={person} />
        <PersonalSection person={person} />
      </Stack>
    </Columns>
  );
}

function Experience({ person: { id, profile } }: { readonly person: PersonView }) {
  const place = useOneInPlace();
  const { open, opener, close } = place;
  const { roles } = profile;
  return (
    <Section
      title="Experience"
      action={
        <Button small aria-label="Add a role" {...opener("add")}>
          Add
        </Button>
      }
    >
      {open === "add" && <EntryForm person={id} kind="role" onClose={close} />}
      {roles.length > 0 && (
        <EntryLines label="Experience" person={id} kind="role" entries={roles} place={place} />
      )}
      {roles.length === 0 && open !== "add" && <p className="section-empty">Nothing yet.</p>}
    </Section>
  );
}
