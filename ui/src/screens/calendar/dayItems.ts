import { personAt } from "../../frame/addresses";
import type { useOver } from "../../frame/useOver";
import type { BirthdayLine, DayView, EventView, PersonRef, PromiseView } from "../../store";

/** One thing a day holds. */
export type Item =
  | { readonly kind: "event"; readonly key: string; readonly event: EventView }
  | { readonly kind: "promise"; readonly key: string; readonly promise: PromiseView }
  | { readonly kind: "birthday"; readonly key: string; readonly birthday: BirthdayLine };

export const eventItem = (event: EventView): Item => ({
  kind: "event",
  key: `event ${event.id}`,
  event,
});

/** What a day holds, in the order it is drawn. */
export const itemsOf = ({ events, promises, birthdays }: DayView): Item[] => [
  ...events.map(eventItem),
  ...promises.map((promise): Item => ({ kind: "promise", key: `promise ${promise.id}`, promise })),
  ...birthdays.map(
    (birthday): Item => ({ kind: "birthday", key: `birthday ${birthday.person.id}`, birthday }),
  ),
];

/** Where an item opens: its panel, or the person whose birthday it is. */
export const linkOf = (item: Item, linkTo: ReturnType<typeof useOver>["linkTo"]) => {
  if (item.kind === "event") return linkTo("event", { edit: item.event.id });
  if (item.kind === "promise") return linkTo("promise", { edit: item.promise.id });
  return { to: personAt(item.birthday.person.id) };
};

export const firstNames = (people: readonly PersonRef[]): string =>
  people.map(({ first_name }) => first_name).join(", ");

/** The whole name when there is one, else the first names, in the way `several` puts them. */
export const namesOf = (
  people: readonly PersonRef[],
  several: (people: readonly PersonRef[]) => string,
): string => (people.length === 1 && people[0] ? people[0].name : several(people));

/** An event in words, where its line has no room for them: "13:00 Coffee with Lea, Tom". */
export const wordsOf = ({ at, what, people }: EventView): string =>
  `${at ? `${at} ` : ""}${what} with ${firstNames(people)}`;
