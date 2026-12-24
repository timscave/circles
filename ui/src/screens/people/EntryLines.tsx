import { organizationAt } from "../../frame/addresses";
import { TextLink } from "../../parts/Button";
import type { OpenPlace } from "../../parts/InPlace";
import { Line, LineButton } from "../../parts/Line";
import { List } from "../../parts/List";
import { Via } from "../../profile/Via";
import type { EntryView, PlaceView } from "../../store";
import { EntryForm, type EntryKind } from "./EntryForm";
import "./About.css";

/** An organization, as a link while it is there. */
export function Place({ at: { name, organization } }: { readonly at: PlaceView }) {
  return organization ? <TextLink to={organizationAt(organization)}>{name}</TextLink> : name;
}

interface EntryLinesProps {
  /** For a screen reader: "Experience". */
  readonly label: string;
  readonly person: number;
  readonly kind: EntryKind;
  readonly entries: readonly EntryView[];
  readonly place: OpenPlace;
}

/** What someone did or studied. A line becomes a form where it stands. */
export function EntryLines({ label, person, kind, entries, place }: EntryLinesProps) {
  const { open, opener, close } = place;
  return (
    <List label={label}>
      {entries.map((one) =>
        one.entry === open ? (
          <EntryForm key={one.entry} person={person} kind={kind} entry={one} onClose={close} />
        ) : (
          <Line key={one.entry} tail={<span className="entry-period mono">{one.period}</span>}>
            <span className="entry-title">
              <LineButton {...opener(one.entry)}>{one.title || "No title"}</LineButton>
            </span>
            {(one.at || one.via) && (
              <div className="entry-place">
                {one.at && <Place at={one.at} />}
                <Via agent={one.via} />
              </div>
            )}
          </Line>
        ),
      )}
    </List>
  );
}
