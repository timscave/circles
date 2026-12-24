import type { ComponentType } from "react";
import { type OverName, useOver } from "../useOver";
import { AddEvent } from "./AddEvent";
import { AddPerson } from "./AddPerson";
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
};

/** What the address says is open over the screen. */
export function Over() {
  const { over, close } = useOver();
  if (!over) return null;
  const Part = PARTS[over];
  return <Part onClose={close} />;
}
