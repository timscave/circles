import type { ComponentType } from "react";
import { type OverName, useOver } from "../useOver";
import { AddEvent } from "./AddEvent";
import { AddOrganization } from "./AddOrganization";
import { AddPerson } from "./AddPerson";
import { AddPromise } from "./AddPromise";
import { LogConversation } from "./LogConversation";
import { Search } from "./Search";
import { StartThread } from "./StartThread";
import type { OverProps } from "./types";

const PARTS: Readonly<Record<OverName, ComponentType<OverProps>>> = {
  search: Search,
  log: LogConversation,
  person: AddPerson,
  event: AddEvent,
  thread: StartThread,
  promise: AddPromise,
  organization: AddOrganization,
};

/** What the address says is open over the screen. */
export function Over() {
  const { over, about, close } = useOver();
  if (!over) return null;
  const Part = PARTS[over];
  // About something else it is another form, which starts again.
  return <Part key={JSON.stringify(about)} about={about} onClose={close} />;
}
