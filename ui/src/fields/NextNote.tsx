import type { NextContact } from "../store";

const wordsOf = ({ before, after }: NextContact): string => {
  if (!before) return "Next contact on";
  return before === after ? "Next contact stays" : "Next contact moves to";
};

interface NextNoteProps {
  readonly contacts: readonly NextContact[];
  /** For someone who is being added: it says where their rhythm comes from too. */
  readonly isAdded?: boolean;
  /** They have not talked yet. */
  readonly isFirst?: boolean;
}

/** Where saving puts the next contact, at the foot of a form. */
export function NextNote({ contacts, isAdded, isFirst }: NextNoteProps) {
  const [first, ...others] = contacts.filter(({ after }) => after);
  if (!first) return null;
  if (others.length === 0) {
    return (
      <>
        {isFirst ? "First contact on" : wordsOf(first)} <b>{first.text}</b>
        {isAdded && first.rhythm.from && `, ${first.rhythm.from}`}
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
