import { useCallback, useMemo } from "react";
import { VirtualList } from "../parts/VirtualList";
import { useRead } from "../store";
import { ConversationLine } from "./ConversationLine";

/** How many are read at once. */
const PAGE = 50;
/** About how high one with a line of text is. */
const HEIGHT = 58;

interface ConversationListProps {
  /** Whose they are: one of the three. */
  readonly person?: number;
  readonly thread?: number;
  readonly organization?: number;
  /** How many there are. */
  readonly total: number;
  /** Says with whom each was, on a thread or an organization. */
  readonly withPeople?: boolean;
}

type AtProps = Omit<ConversationListProps, "total"> & { readonly at: number };

/** The one at a place in the list. The lines of a page ask the same question, answered once. */
function At({ at, withPeople, ...whose }: AtProps) {
  const start = at - (at % PAGE);
  const { data } = useRead("list_conversations", { ...whose, offset: start, limit: PAGE });
  const conversation = data?.conversations[at - start];
  return conversation && <ConversationLine conversation={conversation} withPeople={withPeople} />;
}

const itself = (at: number) => at;

/** All the conversations, the latest first. They are read as he scrolls. */
export function ConversationList(props: ConversationListProps) {
  const { person, thread, organization, total, withPeople } = props;
  const places = useMemo(() => Array.from({ length: total }, (_, at) => at), [total]);
  const line = useCallback(
    (at: number) => <At {...{ at, person, thread, organization, withPeople }} />,
    [person, thread, organization, withPeople],
  );
  return (
    <VirtualList label="Conversations" items={places} keyOf={itself} line={line} height={HEIGHT} />
  );
}
