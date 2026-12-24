import { useState } from "react";
import { Navigate, useParams } from "react-router";
import { settingsAt } from "../../frame/addresses";
import { Button } from "../../parts/Button";
import { PageHeader } from "../../parts/PageHeader";
import { Tabs } from "../../parts/Tabs";
import { useRead } from "../../store";
import { AddAgent } from "./AddAgent";
import { Agents } from "./Agents";
import { Circles, type Editing } from "./Circles";
import { YourData } from "./YourData";
import "./Settings.css";

/** His circles, the programs that record for him, and what he keeps of it all. */
export function Settings() {
  const { tab } = useParams();
  const circles = useRead("list_circles", {}).data?.circles ?? [];
  const agents = useRead("list_agents", {}).data?.agents ?? [];
  const [editing, setEditing] = useState<Editing>();
  const [isAdding, setAdding] = useState(false);
  if (tab !== "circles" && tab !== "agents" && tab !== "data") {
    return <Navigate to={settingsAt("circles")} replace />;
  }
  return (
    <>
      <PageHeader title="Settings">
        {tab === "circles" && circles.length > 0 && (
          <Button icon="plus" onClick={() => setEditing("new")}>
            Add a circle
          </Button>
        )}
        {tab === "agents" && agents.length > 0 && (
          <Button icon="plus" onClick={() => setAdding(true)}>
            Add an agent
          </Button>
        )}
      </PageHeader>
      <Tabs
        label="Settings"
        current={settingsAt(tab)}
        tabs={[
          { name: "Circles", count: circles.length, to: settingsAt("circles") },
          { name: "Agents", count: agents.length, to: settingsAt("agents") },
          { name: "Your data", to: settingsAt("data") },
        ]}
      />
      <div className="settings">
        {tab === "circles" && <Circles circles={circles} editing={editing} onEdit={setEditing} />}
        {tab === "agents" && <Agents agents={agents} onAdd={() => setAdding(true)} />}
        {tab === "data" && <YourData />}
      </div>
      {isAdding && <AddAgent onClose={() => setAdding(false)} />}
    </>
  );
}
