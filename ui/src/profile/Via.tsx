import "./profile.css";

/** The agent that added a fact. Nothing for one he wrote himself. */
export function Via({ agent }: { readonly agent: string | null | undefined }) {
  if (!agent) return null;
  // The space stands outside: a screen reader drops one at the start of a part.
  return (
    <>
      {" "}
      <span className="fact-via mono">via {agent}</span>
    </>
  );
}
