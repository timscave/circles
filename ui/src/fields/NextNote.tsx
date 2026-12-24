import type { NextContact } from "../store";

const wordsOf = ({ before, after }: NextContact): string => {
  if (!before) return "Next contact on";
  return before === after ? "Next contact stays" : "Next contact moves to";
};

/** Where saving puts the next contact, at the foot of a form. */
export function NextNote({ contacts }: { readonly contacts: readonly NextContact[] }) {
  const [first, ...others] = contacts.filter(({ after }) => after);
  if (!first) return null;
  if (others.length === 0) {
    return (
      <>
        {wordsOf(first)} <b>{first.text}</b>
      </>
    );
  }
  return (
    <>
      Next contacts:{" "}
      {[first, ...others].slice(0, 3).map(({ person, name, text }, index) => (
        <span key={person}>
          {index > 0 && ", "}
          {name} <b>{text}</b>
        </span>
      ))}
      {others.length > 2 && ` and ${others.length - 2} more`}
    </>
  );
}
