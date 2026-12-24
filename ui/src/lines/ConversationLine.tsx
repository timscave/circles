import { useLinkTo } from "../frame/useOver";
import { Line, LineLink } from "../parts/Line";
import { PeopleLine } from "../parts/Person";
import type { ConversationView } from "../store";
import "./lines.css";

interface ConversationLineProps {
  readonly conversation: ConversationView;
  /** With whom it was, where that is not plain: on a thread or an organization. */
  readonly withPeople?: boolean;
}

/** One conversation: the day and how, what was said, and the agent that recorded it. It opens to be edited. */
export function ConversationLine({ conversation, withPeople }: ConversationLineProps) {
  const { id, day, how_text, said, people, via } = conversation;
  const linkTo = useLinkTo();
  const names = people.map(({ first_name }) => first_name);
  return (
    <Line
      lead={
        <span className="conversation-when">
          <LineLink aria-label={`${day}, ${said || how_text}`} {...linkTo("log", { edit: id })}>
            <b className="mono">{day}</b>
          </LineLink>
          <span>{how_text}</span>
        </span>
      }
      tail={
        withPeople && (
          <span className="conversation-with">
            <PeopleLine people={people}>{new Intl.ListFormat("en-GB").format(names)}</PeopleLine>
          </span>
        )
      }
    >
      <p className="conversation-said">
        {said || <span className="unsaid">Nothing written down.</span>}
        {via && <span className="via"> via {via}</span>}
      </p>
    </Line>
  );
}
