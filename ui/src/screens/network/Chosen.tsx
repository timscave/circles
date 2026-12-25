import { type ReactNode, type RefObject, useId } from "react";
import { organizationAt, personAt } from "../../frame/addresses";
import { IconButton, LinkButton } from "../../parts/Button";
import { CircleName } from "../../parts/CircleName";
import { OrganizationMark } from "../../parts/OrganizationMark";
import { Initials, Person } from "../../parts/Person";
import { type ForceView, type LinkedTo, type PersonRef, useRead } from "../../store";
import { keyOf, type Node } from "./net";

interface ChosenProps {
  readonly node: Node;
  readonly organizations: boolean;
  readonly force: ForceView | undefined;
  readonly title: RefObject<HTMLHeadingElement | null>;
  readonly onChoose: (key: string) => void;
  /** The one whose line has the pointer or the focus. */
  readonly onPoint: (key: string | undefined) => void;
  readonly onClose: () => void;
}

/** The one that is chosen: who it is, how much it holds together, and whom it is linked to and why. */
export function Chosen(props: ChosenProps) {
  return props.node.isOrganization ? (
    <ChosenOrganization {...props} />
  ) : (
    <ChosenPerson {...props} />
  );
}

function ChosenPerson(props: ChosenProps) {
  const { node, organizations } = props;
  const { data: person } = useRead("get_person", { person: node.id });
  const { data } = useRead("list_links", { person: node.id, organizations });
  if (!person || !data) return null;
  const { initials, colour, ring, role, circles, last } = person;
  return (
    <Card
      {...props}
      mark={<Person initials={initials} colour={colour} ring={ring ?? null} size={36} />}
      what={role}
      at={personAt(node.id)}
      lines={data.links.flatMap(lineOf)}
    >
      {circles.map(({ id, name, colour }) => (
        <CircleName key={id} name={name} colour={colour} />
      ))}
      {last ? (
        <span>
          Last talked <b>{last.day}</b>
        </span>
      ) : (
        <span>You have not talked yet.</span>
      )}
    </Card>
  );
}

const lineOf = ({ person, organization, why }: LinkedTo): Line[] => {
  if (person) return [personLine(person, why)];
  if (!organization) return [];
  const { id, name, initials } = organization;
  const mark = <OrganizationMark key={id} initials={initials} size={28} />;
  return [{ key: keyOf("organization", id), name, why, mark }];
};

const personLine = (person: Omit<PersonRef, "first_name">, why: string): Line => {
  const { id, name, initials, colour } = person;
  const mark = <Initials key={id} initials={initials} colour={colour} size={26} />;
  return { key: keyOf("person", id), name, why, mark };
};

function ChosenOrganization(props: ChosenProps) {
  const { id } = props.node;
  const { data: organization } = useRead("get_organization", { organization: id });
  if (!organization) return null;
  const { initials, line, here, before } = organization;
  return (
    <Card
      {...props}
      mark={<OrganizationMark initials={initials} />}
      what={line}
      at={organizationAt(id)}
      lines={[
        ...here.map((one) => personLine(one, one.title || "Here now")),
        ...before.map((one) => personLine(one, one.was)),
      ]}
    />
  );
}

interface Line {
  readonly key: string;
  readonly name: string;
  readonly why: string;
  readonly mark: ReactNode;
}

interface CardProps extends ChosenProps {
  readonly mark: ReactNode;
  /** Under the name: the role, or the sector and the city. */
  readonly what: string;
  readonly at: string;
  readonly lines: readonly Line[];
  readonly children?: ReactNode;
}

function Card(props: CardProps) {
  const { node, force, title, mark, what, at, lines, children } = props;
  const { onChoose, onPoint, onClose } = props;
  const [name, linked] = [useId(), useId()];
  return (
    <section className="network-card network-chosen" aria-labelledby={name}>
      <header>
        {mark}
        <div>
          <h2 ref={title} id={name} tabIndex={-1}>
            {node.name}
          </h2>
          {what && <p>{what}</p>}
        </div>
        <IconButton icon="close" label="Close" onClick={onClose} />
      </header>
      {children && <p className="network-facts">{children}</p>}
      <LinkButton small icon="open-link" to={at}>
        Open the page
      </LinkButton>
      {force && (
        <dl>
          <dt>Reach</dt>
          <dd className="mono">{force.reach}</dd>
          <dt>Bridge</dt>
          <dd className="mono">{force.bridge}</dd>
        </dl>
      )}
      {lines.length === 0 ? (
        <p className="network-nobody">Linked to nobody yet.</p>
      ) : (
        <>
          <h3 id={linked}>
            Linked to <span className="mono">{lines.length}</span>
          </h3>
          <ul aria-labelledby={linked}>
            {lines.map(({ key, name, why, mark }) => (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => onChoose(key)}
                  onPointerEnter={() => onPoint(key)}
                  onPointerLeave={() => onPoint(undefined)}
                  onFocus={() => onPoint(key)}
                  onBlur={() => onPoint(undefined)}
                >
                  {mark}
                  <span>
                    <b>{name}</b> <span className="network-why">{why}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
