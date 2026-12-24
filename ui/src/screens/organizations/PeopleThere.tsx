import type { ReactNode } from "react";
import { personAt } from "../../frame/addresses";
import { useOver } from "../../frame/useOver";
import { NextWords } from "../../lines/NextWords";
import { PromiseLine } from "../../lines/PromiseLine";
import { LinkButton } from "../../parts/Button";
import { Columns, Stack } from "../../parts/CardPage";
import { EmptyState } from "../../parts/EmptyState";
import { Line, LineLink } from "../../parts/Line";
import { List } from "../../parts/List";
import { Person } from "../../parts/Person";
import { Section } from "../../parts/Section";
import { KeepInMind } from "../../profile/KeepInMind";
import type { Before, Here, OrganizationView } from "../../store";
import { SaidLine } from "./SaidLine";

/** Who is there now and who used to be, what to keep in mind, and the promises with them. */
export function PeopleThere({ organization }: { readonly organization: OrganizationView }) {
  const { id, name, here, before, keep_in_mind, promises } = organization;
  const { linkTo } = useOver();
  const add = linkTo("person", { organization: id });
  if (here.length + before.length === 0) {
    return (
      <Stack>
        <Section title="People you know here" count={0} ruled={false}>
          <EmptyState
            title="You know nobody here yet."
            action={
              <LinkButton look="main" icon="plus" {...add}>
                Add a person
              </LinkButton>
            }
          >
            Someone you add with {name} as their organization shows up on this page.
          </EmptyState>
        </Section>
        {/* The card shows them, and the panel changes the first one. */}
        {keep_in_mind.length > 1 && (
          <KeepInMind owner={{ organization: id }} facts={keep_in_mind} />
        )}
      </Stack>
    );
  }
  return (
    <Stack>
      <Section
        title="People you know here"
        count={here.length}
        ruled={false}
        action={
          <LinkButton small aria-label="Add someone here" {...add}>
            Add
          </LinkButton>
        }
      >
        {here.length > 0 ? (
          <List label="People you know here">
            {here.map((one) => (
              <HereLine key={one.id} one={one} />
            ))}
          </List>
        ) : (
          <p className="section-empty">Nobody now.</p>
        )}
      </Section>
      {before.length > 0 && (
        <Section title="Used to be here" count={before.length}>
          <List label="Used to be here">
            {before.map((one) => (
              <BeforeLine key={one.id} one={one} />
            ))}
          </List>
        </Section>
      )}
      <Columns>
        <KeepInMind owner={{ organization: id }} facts={keep_in_mind} />
        <Section title="Promises">
          {promises.length > 0 ? (
            <List label="Promises">
              {promises.map((promise) => (
                <PromiseLine key={promise.id} promise={promise} />
              ))}
            </List>
          ) : (
            <p className="section-empty">None open.</p>
          )}
        </Section>
      </Columns>
    </Stack>
  );
}

function HereLine({ one }: { readonly one: Here }) {
  const { title, last } = one;
  return (
    <PersonLine one={one} role={title}>
      {last && <SaidLine day={last.day} text={last.said} />}
    </PersonLine>
  );
}

function BeforeLine({ one }: { readonly one: Before }) {
  return (
    <PersonLine one={one} role={one.role}>
      <p className="said-line">{one.was}</p>
    </PersonLine>
  );
}

interface PersonLineProps {
  readonly one: Here | Before;
  readonly role: string;
  /** The last thing they said, or what they did here. */
  readonly children: ReactNode;
}

function PersonLine({ one, role, children }: PersonLineProps) {
  const { id, name, initials, colour, ring, next } = one;
  return (
    <Line lead={<Person initials={initials} colour={colour} ring={ring ?? null} size={36} />}>
      <div className="here-line">
        <div>
          <LineLink to={personAt(id)}>
            <b className="here-name">{name}</b>
          </LineLink>
          <span className="here-role">{role}</span>
        </div>
        <div>{children}</div>
        <div className="here-next">{next && <NextWords next={next} />}</div>
      </div>
    </Line>
  );
}
