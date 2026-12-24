import { personAt } from "../frame/addresses";
import { TextLink } from "../parts/Button";
import type { Part } from "../store";

/** A text where the names of his people lead to them. */
export function NamedText({ parts }: { readonly parts: readonly Part[] }) {
  return parts.map(({ text, person }, at) =>
    person ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: a part has nothing else, and none moves
      <TextLink key={at} to={personAt(person)}>
        {text}
      </TextLink>
    ) : (
      text
    ),
  );
}
