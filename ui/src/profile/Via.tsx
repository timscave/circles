import "./profile.css";

/** The agent that added a fact. Nothing for one he wrote himself. */
export function Via({ agent }: { readonly agent: string | null | undefined }) {
  return agent ? <span className="fact-via mono"> via {agent}</span> : null;
}
