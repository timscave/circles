import { useState } from "react";
import { Button } from "../parts/Button";
import { Checkbox } from "../parts/Checkbox";
import { Dialog, FormPart, SidePanel } from "../parts/Form";
import { Notice } from "../parts/Notice";
import { ToggleField } from "../parts/Segmented";
import { TextArea } from "../parts/TextField";
import { How, PartOf, When, With } from "./Fields";
import { Section } from "./Section";

type Open = "panel" | "dialog" | "delete" | "notice" | "refused";

function Panel({ onClose }: { readonly onClose: () => void }) {
  const [said, setSaid] = useState("");
  const [kept, setKept] = useState(false);
  const [week, setWeek] = useState("two");
  const [hasPart, setPart] = useState(false);
  return (
    <SidePanel
      title="Log a conversation"
      submit="Save"
      note={
        <>
          Next contact moves to <b>21 Jan</b>
        </>
      }
      onClose={onClose}
      onSubmit={onClose}
    >
      <With />
      <PartOf />
      <div className="gallery-how">
        <How />
        <When />
      </div>
      <TextArea
        label="What was said"
        value={said}
        onChange={setSaid}
        placeholder="A line or two is enough."
        autoFocus
      />
      <Checkbox
        label="Send the seed list"
        detail="you · by 24 Dec"
        checked={kept}
        onChange={setKept}
      />
      {hasPart ? (
        <FormPart title="A rhythm while it is open" onRemove={() => setPart(false)}>
          <ToggleField
            bare
            label="Contact"
            value={week}
            onChange={setWeek}
            options={[
              { id: "one", name: "Every week" },
              { id: "two", name: "Every 2 weeks" },
              { id: "month", name: "Every month" },
            ]}
          />
        </FormPart>
      ) : (
        <span>
          <Button look="add" onClick={() => setPart(true)}>
            + A rhythm while it is open
          </Button>
        </span>
      )}
    </SidePanel>
  );
}

function Closing({ onClose }: { readonly onClose: () => void }) {
  const [end, setEnd] = useState("landed");
  const [line, setLine] = useState("");
  return (
    <Dialog
      title="Close the thread"
      submit="Close it"
      note={
        <>
          The <b>2 open promises</b> stay open
        </>
      }
      onClose={onClose}
      onSubmit={onClose}
    >
      <ToggleField
        label="Spring concert · how did it end?"
        value={end}
        onChange={setEnd}
        options={[
          { id: "landed", name: "Landed" },
          { id: "not", name: "Not landed" },
          { id: "dropped", name: "Dropped" },
        ]}
      />
      <TextArea label="One line to remember" optional value={line} onChange={setLine} lines={2} />
    </Dialog>
  );
}

export function Overlays() {
  const [open, setOpen] = useState<Open>();
  const close = () => setOpen(undefined);
  const buttons: readonly (readonly [Open, string])[] = [
    ["panel", "Side panel"],
    ["dialog", "Dialog"],
    ["delete", "Dialog that deletes"],
    ["notice", "Notice"],
    ["refused", "Notice with what went wrong"],
  ];
  return (
    <Section name="Over the page">
      {buttons.map(([id, name]) => (
        <Button key={id} onClick={() => setOpen(id)}>
          {name}
        </Button>
      ))}
      {open === "panel" && <Panel onClose={close} />}
      {open === "dialog" && <Closing onClose={close} />}
      {open === "delete" && (
        <Dialog title="Delete Lea Petit" submit="Delete" danger onClose={close} onSubmit={close}>
          <p>The conversations and promises with Lea are deleted too.</p>
        </Dialog>
      )}
      <div role="status">
        {open === "notice" && <Notice message="Conversation with Lea saved." onDismiss={close} />}
      </div>
      {open === "refused" && (
        <Notice
          refused
          message="The conversation was not saved."
          next="Someone changed it since you opened it. Open it again and save once more."
          onDismiss={close}
        />
      )}
    </Section>
  );
}
