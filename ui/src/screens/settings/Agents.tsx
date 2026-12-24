import { useState } from "react";
import { Button } from "../../parts/Button";
import { EmptyState } from "../../parts/EmptyState";
import { Dialog } from "../../parts/Form";
import { Menu } from "../../parts/Select";
import { type Access, type AgentView, useWrite } from "../../store";

const MAY: readonly { readonly id: Access; readonly name: string }[] = [
  { id: "read_and_record", name: "Reads and records" },
  { id: "read_only", name: "Reads only" },
];

interface AgentsProps {
  readonly agents: readonly AgentView[];
  readonly onAdd: () => void;
}

/** The programs that read and record for him, each with a key of its own. */
export function Agents({ agents, onAdd }: AgentsProps) {
  const run = useWrite();
  const [removing, setRemoving] = useState<AgentView>();
  if (agents.length === 0) {
    return (
      <EmptyState
        title="You have added no agent yet."
        action={
          <Button look="main" icon="plus" onClick={onAdd}>
            Add an agent
          </Button>
        }
      >
        An agent is a program that reads and records for you, such as an assistant on your phone.
        What it records shows on Today until you have checked it.
      </EmptyState>
    );
  }
  return (
    <>
      <ul className="settings-lines">
        {agents.map((agent) => {
          const { id, name, may, paused, line } = agent;
          return (
            <li key={id} aria-label={name}>
              <b>{name}</b>
              <Menu
                label={`What ${name} may do`}
                value={may}
                options={MAY}
                onChange={(to) => run("edit_agent", { agent: id, may: to })}
              />
              <span className="agent-line mono">{paused ? `paused · ${line}` : line}</span>
              <span className="agent-buttons">
                <Button
                  look="quiet"
                  aria-label={`${paused ? "Resume" : "Pause"} ${name}`}
                  onClick={() => run(paused ? "resume_agent" : "pause_agent", { agent: id })}
                >
                  {paused ? "Resume" : "Pause"}
                </Button>
                <Button
                  look="quiet"
                  aria-label={`Remove ${name}`}
                  onClick={() => setRemoving(agent)}
                >
                  Remove
                </Button>
              </span>
            </li>
          );
        })}
      </ul>
      {removing && (
        <Dialog
          title={`Remove ${removing.name}?`}
          submit="Remove"
          danger
          onClose={() => setRemoving(undefined)}
          onSubmit={() => {
            run("remove_agent", { agent: removing.id });
            setRemoving(undefined);
          }}
        >
          <p>Its key stops working for good.</p>
          <p>What it recorded stays, with its name.</p>
        </Dialog>
      )}
    </>
  );
}
