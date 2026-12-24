import { CircleName, CircleSquare } from "../parts/CircleName";
import { CIRCLE_COLOURS } from "../parts/colours";
import { ICONS, Icon } from "../parts/Icon";
import { Mark } from "../parts/Mark";
import { OrganizationMark } from "../parts/OrganizationMark";
import { Initials, PeopleLine, Person } from "../parts/Person";
import type { RingState } from "../parts/Ring";
import { ThreadTag } from "../parts/ThreadTag";
import { Section } from "./Section";
import { PEOPLE } from "./sample";

const RINGS: readonly (RingState | null)[] = [
  { state: "ahead", share: 0 },
  { state: "ahead", share: 0.4 },
  { state: "ahead", share: 0.93 },
  { state: "today", share: 1 },
  { state: "late", share: 0.1 },
  { state: "late", share: 1 },
  null,
];

export function Marks() {
  return (
    <>
      {([76, 50, 36, 34] as const).map((size) => (
        <Section key={size} name={`Person, ${size}`}>
          {RINGS.map((ring, at) => (
            <Person
              key={ring ? `${ring.state} ${ring.share}` : "none"}
              initials="LP"
              colour={CIRCLE_COLOURS[at] ?? null}
              ring={ring}
              size={size}
            />
          ))}
          <Person initials="NC" colour={null} ring={null} size={size} />
        </Section>
      ))}
      <Section name="Initials and people in one line">
        <PeopleLine people={PEOPLE.slice(0, 2)}>Lea and Tom</PeopleLine>
        <PeopleLine people={PEOPLE.slice(0, 4)}>Lea, Tom and 2 more</PeopleLine>
        <PeopleLine people={PEOPLE.slice(2, 3)} size={20}>
          Nora Blum
        </PeopleLine>
        <Initials initials="LP" colour="blue" size={30} square />
        <Initials initials="AM" colour="violet" size={30} square />
      </Section>
      <Section name="Organization">
        {([62, 50, 34, 28] as const).map((size) => (
          <OrganizationMark key={size} initials="CB" size={size} />
        ))}
      </Section>
      <Section name="Circle, thread and agent">
        {([14, 9, 7] as const).map((size) => (
          <CircleSquare key={size} colour="green" size={size} />
        ))}
        <CircleName colour="teal" name="Workshop" />
        <ThreadTag>Spring concert</ThreadTag>
        <ThreadTag small>HelperBot</ThreadTag>
      </Section>
      <Section name="Icons">
        <Mark />
        {ICONS.map((name) => (
          <span key={name} className="gallery-colour">
            <Icon name={name} /> {name}
          </span>
        ))}
      </Section>
    </>
  );
}
