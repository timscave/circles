import module from "../../wasm/circles-mock.wasm?url";
import { Opening } from "../store/Opening";
import { compile } from "../store/rules";
import { clock } from "../store/Store";
import { fillKnown, NOW } from "./known";
import { MockServer } from "./MockServer";
import { StandIn } from "./StandIn";

/**
 * The mock mode: a generated address book of a first year, one of ten years at `/?large`, an empty
 * one at `/?new`, or the known one of the tests at `/?known`, whose time stands still.
 */
export async function openMock(): Promise<Opening> {
  const { search } = window.location;
  if (search === "?known") {
    const known = await StandIn.start(await compile(module), { now: NOW, fixed: true });
    fillKnown(known);
    return new Opening(new MockServer(known), module);
  }
  const sample = search === "?large" ? "large" : "small";
  const standIn = await StandIn.start(await compile(module), {
    now: clock(),
    ...(search !== "?new" && { sample }),
  });
  if (search !== "?new") anAgentRecords(standIn);
  return new Opening(new MockServer(standIn, clock), module);
}

/** Something to check on Today. */
function anAgentRecords(standIn: StandIn) {
  const { record } = standIn.mustWrite({
    name: "add_agent",
    input: { name: "Notes", may: "read_and_record" },
  });
  const agent = record ?? undefined;
  standIn.mustWrite({
    name: "log_conversation",
    input: {
      with: ["Ada Abel"],
      how: "call",
      said: "She found a room for the workshop. It is free from the second week on.",
      promises: [{ owes: "you", what: "Send the list of guests" }],
    },
    agent,
  });
  standIn.mustWrite({
    name: "add_person",
    input: { name: "Gisela Hahn", role: "Set designer", city: "Ghent" },
    agent,
  });
}
