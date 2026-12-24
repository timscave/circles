import type { PersonRef } from "../store";

const LIST = new Intl.ListFormat("en-GB");

/** Their full names: "Nora Blum and Ivo Lund". */
export const namesOf = (people: readonly Pick<PersonRef, "name">[]): string =>
  LIST.format(people.map(({ name }) => name));
