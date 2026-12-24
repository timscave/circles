import { Button } from "../parts/Button";
import { useInPlace } from "../parts/InPlace";
import { Section } from "../parts/Section";
import type { FactView } from "../store";
import { FactForm } from "./FactForm";
import type { Owner } from "./owner";
import { Via } from "./Via";
import "./profile.css";

interface AboutTextProps {
  readonly owner: Owner;
  readonly about: FactView | null | undefined;
  readonly ruled?: boolean;
}

/** The one text about a person or an organization. */
export function AboutText({ owner, about, ruled }: AboutTextProps) {
  const { isOpen, opener, close } = useInPlace();
  const word = about ? "Edit" : "Add";
  return (
    <Section
      title="About"
      ruled={ruled}
      action={
        <Button small aria-label={`${word} the text about them`} {...opener}>
          {word}
        </Button>
      }
    >
      {isOpen ? (
        <FactForm
          owner={owner}
          kind="about"
          label="About"
          fact={about ?? undefined}
          onClose={close}
        />
      ) : about ? (
        <p className="about-text">
          {about.text}
          <Via agent={about.via} />
        </p>
      ) : (
        <p className="section-empty">Nothing yet.</p>
      )}
    </Section>
  );
}
