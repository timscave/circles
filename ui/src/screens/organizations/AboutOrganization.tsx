import { Button } from "../../parts/Button";
import { Facts } from "../../parts/Card";
import { Columns } from "../../parts/CardPage";
import { useOneInPlace } from "../../parts/InPlace";
import { Section } from "../../parts/Section";
import { AboutText } from "../../profile/AboutText";
import { FactForm } from "../../profile/FactForm";
import { byLabel, factRow } from "../../profile/factRow";
import type { OrganizationView } from "../../store";

interface OrganizationProps {
  readonly organization: OrganizationView;
}

/** What it is, in a text, and what is good to know. Each is edited where it stands. */
export function AboutOrganization({ organization }: OrganizationProps) {
  const { id, about } = organization;
  return (
    <Columns>
      <AboutText owner={{ organization: id }} about={about} ruled={false} />
      <GoodToKnow organization={organization} />
    </Columns>
  );
}

const GOOD_TO_KNOW = "Good to know";

function GoodToKnow({ organization: { id, good_to_know } }: OrganizationProps) {
  const place = useOneInPlace();
  const { open, opener, close } = place;
  const shared = { owner: { organization: id }, kind: "good_to_know" } as const;
  const rows = byLabel(good_to_know).map(([label, facts]) =>
    factRow({ ...shared, label, one: GOOD_TO_KNOW, facts, place }),
  );
  return (
    <Section
      title={GOOD_TO_KNOW}
      ruled={false}
      action={
        <Button small aria-label="Add something good to know" {...opener("add")}>
          Add
        </Button>
      }
    >
      {open === "add" && <FactForm {...shared} label={GOOD_TO_KNOW} onClose={close} />}
      {rows.length > 0 && <Facts facts={rows} />}
      {rows.length === 0 && open !== "add" && <p className="section-empty">Nothing yet.</p>}
    </Section>
  );
}
