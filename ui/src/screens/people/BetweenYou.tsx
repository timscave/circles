import { useOver } from "../../frame/useOver";
import { ConversationList } from "../../lines/ConversationList";
import { PromiseLine } from "../../lines/PromiseLine";
import { LinkButton } from "../../parts/Button";
import { Columns, Stack } from "../../parts/CardPage";
import { List } from "../../parts/List";
import { Section } from "../../parts/Section";
import { KeepInMind } from "../../profile/KeepInMind";
import type { PersonView, PromiseView } from "../../store";

/** Who promised. Their page says to whom, unless it is with others too. */
function whoOf({ owes, who, people }: PromiseView, name: string): string {
  if (people.length > 1) return who;
  return owes === "you" ? "You promised" : `${name} promised`;
}

/** What to keep in mind before a call, what each owes the other, and what was said. */
export function BetweenYou({ person }: { readonly person: PersonView }) {
  const { id, first_name, keep_in_mind, promises, conversations_total } = person;
  const { linkTo } = useOver();
  return (
    <Stack>
      <Columns>
        <KeepInMind owner={{ person: id }} facts={keep_in_mind} ruled={false} />
        <Section
          title="Promises"
          ruled={false}
          action={
            <LinkButton small aria-label="Add a promise" {...linkTo("promise", { with: [id] })}>
              Add
            </LinkButton>
          }
        >
          {promises.length > 0 ? (
            <List label="Promises">
              {promises.map((promise) => (
                <PromiseLine key={promise.id} promise={promise}>
                  {whoOf(promise, first_name)}
                </PromiseLine>
              ))}
            </List>
          ) : (
            <p className="section-empty">None open.</p>
          )}
        </Section>
      </Columns>
      <Section title="Conversations" count={conversations_total}>
        {conversations_total > 0 ? (
          <ConversationList person={id} total={conversations_total} />
        ) : (
          <p className="section-empty">You have not talked yet.</p>
        )}
      </Section>
    </Stack>
  );
}
