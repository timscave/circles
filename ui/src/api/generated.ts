// Made by `npm run types` from docs/openapi.json. Do not edit it.

/** What an agent may do. */
export type Access = "read_and_record" | "read_only";

export interface AddAgentInput {
  readonly may: Access;
  /** What it records carries this name. */
  readonly name: string;
}

export interface AddCircleInput {
  /** One that is not used yet when it is not said. */
  readonly colour?: Colour | null;
  /** Contact its people every so many days. Nothing for no rhythm. */
  readonly every?: number | null;
  readonly name: string;
}

export interface AddEventInput {
  /** The time it begins, when it is known. */
  readonly at?: Time | null;
  /** `in_person` when it is not said. */
  readonly how?: EventHow | null;
  readonly on: Date;
  /** The thread it is part of, by id or title. */
  readonly thread?: Ref | null;
  /** What they will do: `Lunch`, `First interview`. */
  readonly what: string;
  /** With whom, by id or name. */
  readonly with: readonly Ref[];
}

export interface AddFactInput {
  readonly kind: FactKind;
  /** What the line is about, as in `How they buy`. For what is good to know. */
  readonly label?: string;
  readonly organization?: Ref | null;
  readonly person?: Ref | null;
  readonly text: string;
}

export interface AddOrganizationInput {
  readonly address?: string;
  /** Add it even though its name looks like one that is there. */
  readonly another?: boolean;
  readonly city?: string;
  /** `company` when it is not said. */
  readonly kind?: OrganizationKind | null;
  readonly linkedin?: string;
  readonly name: string;
  /** Why it is here, or what to keep in mind about it. */
  readonly note?: string;
  readonly sector?: string;
  /** As he would say it: `About 300 people`. */
  readonly size?: string;
  readonly website?: string;
}

export interface AddPersonInput {
  /** Where to reach them on it: an email address, a number, a name. */
  readonly address?: string;
  /** Add them even though someone has this name already. */
  readonly another?: boolean;
  /** The best way to reach them. */
  readonly channel?: Channel | null;
  /** By id or name. The first gives the colour of the initials. */
  readonly circles?: readonly Ref[];
  readonly city?: string;
  /** The first time they talked. */
  readonly conversation?: FirstConversation | null;
  /** Where and through whom they met. */
  readonly how_met?: string;
  /** What to keep in mind about them. */
  readonly keep_in_mind?: string;
  readonly linkedin?: string;
  readonly name: string;
  /** Add the organization when its name only looks like one that is there. */
  readonly new_organization?: boolean;
  /** Where they do it, by id or name. */
  readonly organization?: Ref | null;
  /** What they do: `Operations Director`, or `Cousin`. */
  readonly role?: string;
}

export interface AddPromiseInput {
  /** A day, or nothing for "when you next talk". */
  readonly due?: Date | null;
  /** `you` when he owes it, `them` when it is owed to him. */
  readonly owes: Owes;
  /** The thread it is part of, by id or title. */
  readonly thread?: Ref | null;
  readonly what: string;
  /** Whom it is between him and, by id or name. One person as a rule. */
  readonly with: readonly Ref[];
}

export interface AddRoleInput {
  readonly from?: Partial | null;
  /** Add the organization when its name only looks like one that is there. */
  readonly new_organization?: boolean;
  /** By id or name. A name that is not there adds the organization. */
  readonly organization?: Ref | null;
  readonly person: Ref;
  readonly title?: string;
  /** Nothing for a role that is still running. */
  readonly until?: Partial | null;
}

export interface AddStudyInput {
  readonly from?: Partial | null;
  readonly new_organization?: boolean;
  readonly organization?: Ref | null;
  readonly person: Ref;
  /** What they studied: `Master, supply chain`. */
  readonly title?: string;
  readonly until?: Partial | null;
}

export interface AgentList {
  readonly agents: readonly AgentView[];
}

export interface AgentView {
  readonly id: number;
  /** `last record today 14:10 · 126 records`, `no record yet`. */
  readonly line: string;
  readonly may: Access;
  /** `Reads and records`, `Reads only`. */
  readonly may_text: string;
  readonly name: string;
  readonly paused: boolean;
  readonly records: number;
}

/** The input of an operation that asks for nothing. */
export type BackUpInput = Readonly<Record<string, never>>;

/** The copies, and how it goes with them. */
export interface Backups {
  /** The newest first. */
  readonly copies: readonly Copy[];
  readonly folder: string;
  /** `Every night, on this PC. Last one today 03:00.` */
  readonly text: string;
  /** Why the last one could not be made. */
  readonly trouble?: string | null;
}

/** Someone on a line of a list. */
export interface Before {
  /** The colour of the first circle. Nothing for someone in none. */
  readonly colour?: Colour | null;
  readonly first_name: string;
  readonly id: number;
  readonly initials: string;
  readonly name: string;
  readonly next?: NextView | null;
  readonly ring?: RingView | null;
  /** `VP Engineering, Norvia`. */
  readonly role: string;
  /** `Operations Director here until October 2026.` */
  readonly was: string;
}

/** A birthday, as 03-14, or as 1984-03-14 when the year is known. */
export type Birthday = string;

export interface BirthdayLine {
  readonly person: PersonRef;
  /** `Yasmine’s birthday`. */
  readonly short: string;
  /** `Yasmine Tazi’s birthday`. */
  readonly text: string;
}

export interface BirthdayView {
  readonly on: Birthday;
  /** `14 March`. */
  readonly text: string;
  readonly via?: string | null;
}

export interface CalendarPage {
  readonly days: readonly DayView[];
  /** The first and the last hour the week shows. */
  readonly first_hour: number;
  readonly from: Date;
  readonly last_hour: number;
  readonly next: Date;
  /** How far down the hours now is, from 0 to 1, when it is within them. */
  readonly now?: number | null;
  /** The day to ask for to see the period before, and the one after. */
  readonly previous: Date;
  /** `21 Dec – 3 Jan`. */
  readonly title: string;
  readonly to: Date;
  readonly today: Date;
  readonly view: CalendarView;
}

export type CalendarView = "month" | "two_weeks" | "week" | "list";

/** One that a name may mean. */
export interface Candidate {
  /** Enough to tell it from the others: a role and an organization, or a sector and a city. */
  readonly about: string;
  readonly id: number;
  readonly name: string;
}

/** How to reach someone best. */
export type Channel = "email" | "phone" | "whatsapp" | "linkedin" | "telegram" | "signal";

/** The best way to reach someone. */
export interface ChannelView {
  readonly channel: Channel;
  /** What "Open Email" opens, when the address makes a link. */
  readonly link?: string | null;
  readonly name: string;
}

/** The input of an operation that asks for nothing. */
export type CheckInput = Readonly<Record<string, never>>;

export interface Checked {
  readonly changes: number;
  readonly fine: boolean;
  /** Each in a sentence. */
  readonly problems: readonly string[];
  readonly records: number;
}

export interface CircleList {
  readonly circles: readonly CircleView[];
}

export interface CircleRef {
  readonly colour: Colour;
  readonly id: number;
  readonly name: string;
}

export interface CircleView {
  readonly colour: Colour;
  /** Contact every so many days, or nothing for no rhythm. */
  readonly every?: number | null;
  readonly id: number;
  readonly name: string;
  readonly people: number;
  /** `every 30 days`, `no rhythm`. */
  readonly rhythm: string;
  /** `30 days`, `no rhythm`, in the sidebar. */
  readonly short: string;
}

export interface CloseThreadInput {
  /** One line to remember. */
  readonly line?: string;
  readonly outcome: Outcome;
  readonly thread: Ref;
}

export type Code = "internal" | "invalid" | "not_found" | "ambiguous" | "exists" | "refused" | "stale" | "forbidden" | "unauthorized";

/** The eight colours a circle can have. */
export type Colour = "blue" | "teal" | "ochre" | "violet" | "rust" | "green" | "rose" | "slate";

export interface ConversationDetail {
  /** `24 Nov`. */
  readonly day: string;
  readonly event?: number | null;
  readonly how: How;
  /** `In person`. */
  readonly how_text: string;
  readonly id: number;
  readonly on: Date;
  readonly people: readonly PersonRef[];
  /** The promises made in it, and the ones it found kept. */
  readonly promises: readonly PromiseView[];
  readonly said: string;
  readonly thread?: ThreadRef | null;
  /** The agent that recorded it. */
  readonly via?: string | null;
}

export interface ConversationList {
  readonly conversations: readonly ConversationView[];
  readonly total: number;
}

export interface ConversationView {
  /** `24 Nov`. */
  readonly day: string;
  readonly event?: number | null;
  readonly how: How;
  /** `In person`. */
  readonly how_text: string;
  readonly id: number;
  readonly on: Date;
  readonly people: readonly PersonRef[];
  readonly said: string;
  readonly thread?: ThreadRef | null;
  /** The agent that recorded it. */
  readonly via?: string | null;
}

export interface Copy {
  /** The time it was made. */
  readonly at: Time;
  readonly bytes: number;
  readonly name: string;
  readonly on: Date;
}

export interface Counts {
  readonly agents: number;
  readonly conversations: number;
  readonly events: number;
  readonly organizations: number;
  readonly people: number;
  readonly promises: number;
  readonly threads: number;
}

export interface CountsView {
  /** The number beside Today: the first two together. */
  readonly beside_today: number;
  readonly promised_to_you: number;
  readonly promises_to_keep: number;
  readonly to_contact: number;
  readonly to_meet: number;
}

/** A day, as 2026-12-15. */
export type Date = string;

export interface DayView {
  /** `tomorrow`, `in 2 days`, within a week. */
  readonly away?: string | null;
  readonly birthdays: readonly BirthdayLine[];
  /** `Tue 22 Dec`. */
  readonly day: string;
  readonly events: readonly EventView[];
  /** `21`, or `1 Jan` on the first of a month. */
  readonly number: string;
  readonly on: Date;
  /** Whether it is outside the month that is shown. */
  readonly outside: boolean;
  readonly past: boolean;
  readonly promises: readonly PromiseView[];
  /** In a week, where each event with a time stands in the hours. */
  readonly slots: readonly SlotView[];
  readonly today: boolean;
}

export interface DeleteCircleInput {
  readonly circle: Ref;
}

export interface DeleteOrganizationInput {
  readonly organization: Ref;
}

export interface DeletePersonInput {
  readonly person: Ref;
}

export interface EditAgentInput {
  readonly agent: number;
  readonly may: Access;
}

export interface EditCircleInput {
  readonly circle: Ref;
  readonly colour?: Colour | null;
  /** Null for no rhythm. */
  readonly every?: number | null;
  readonly name?: string | null;
}

export interface EditConversationInput {
  readonly conversation: number;
  readonly how?: How | null;
  readonly on?: Date | null;
  readonly said?: string | null;
  /** Null takes it out of its thread. */
  readonly thread?: Ref | null;
  /** Everyone it was with. */
  readonly with?: readonly Ref[] | null;
}

export interface EditEventInput {
  /** Null when the time is not known. */
  readonly at?: Time | null;
  readonly event: number;
  readonly how?: EventHow | null;
  readonly on?: Date | null;
  readonly thread?: Ref | null;
  readonly what?: string | null;
  /** Everyone who comes. */
  readonly with?: readonly Ref[] | null;
}

export interface EditFactInput {
  readonly entry: number;
  readonly label?: string | null;
  readonly organization?: Ref | null;
  readonly person?: Ref | null;
  readonly text?: string | null;
}

export interface EditOrganizationInput {
  readonly address?: string | null;
  readonly city?: string | null;
  readonly kind?: OrganizationKind | null;
  readonly linkedin?: string | null;
  readonly name?: string | null;
  /** The first thing to keep in mind about it. An empty text takes it off. */
  readonly note?: string | null;
  readonly organization: Ref;
  readonly sector?: string | null;
  readonly size?: string | null;
  readonly website?: string | null;
}

export interface EditPersonInput {
  readonly address?: string | null;
  readonly channel?: Channel | null;
  /** All of their circles, the first for the colour. */
  readonly circles?: readonly Ref[] | null;
  readonly city?: string | null;
  readonly how_met?: string | null;
  readonly linkedin?: string | null;
  readonly name?: string | null;
  readonly new_organization?: boolean;
  /** Where they are in their present role. Null takes it away. */
  readonly organization?: Ref | null;
  readonly person: Ref;
  /** The title of their present role. Empty takes the title away. */
  readonly role?: string | null;
}

export interface EditPromiseInput {
  /** A day, or null for "when you next talk". */
  readonly due?: Date | null;
  readonly owes?: Owes | null;
  readonly promise: number;
  readonly thread?: Ref | null;
  readonly what?: string | null;
  readonly with?: readonly Ref[] | null;
}

export interface EditRoleInput {
  /** The number of the role on the profile. */
  readonly entry: number;
  readonly from?: Partial | null;
  readonly new_organization?: boolean;
  readonly organization?: Ref | null;
  readonly person: Ref;
  readonly title?: string | null;
  /** Null for one that is still running. */
  readonly until?: Partial | null;
}

export interface EditStudyInput {
  readonly entry: number;
  readonly from?: Partial | null;
  readonly new_organization?: boolean;
  readonly organization?: Ref | null;
  readonly person: Ref;
  readonly title?: string | null;
  readonly until?: Partial | null;
}

export interface EditThreadInput {
  readonly about?: string | null;
  /** 7, 14 or 30 days, or null for none. */
  readonly every?: number | null;
  /** The organization is another one than those with a name like it. */
  readonly new_organization?: boolean;
  readonly organization?: Ref | null;
  readonly thread: Ref;
  readonly title?: string | null;
  /** Everyone in it. */
  readonly with?: readonly Ref[] | null;
}

export interface EndingView {
  /** One line to remember. */
  readonly line: string;
  readonly on: Date;
  readonly outcome: Outcome;
  /** `Landed 18 Dec`. */
  readonly text: string;
}

/** The kinds of record. */
export type Entity = "circle" | "agent" | "organization" | "person" | "thread" | "event" | "conversation" | "promise";

/** A role or a study on a profile. */
export interface EntryView {
  readonly at?: PlaceView | null;
  readonly entry: number;
  /** `2023` or `2026-11`. */
  readonly from?: Partial | null;
  /** `Nov 2026 – now`. */
  readonly period: string;
  readonly title: string;
  readonly until?: Partial | null;
  readonly via?: string | null;
}

export interface EventDetail {
  readonly at?: Time | null;
  /** The conversation that tells how it went. */
  readonly conversation?: number | null;
  /** `Thu 24 Dec`. */
  readonly day: string;
  /** `Ended 15:30`, once it is over and nobody said how it went. */
  readonly ended?: string | null;
  readonly how: EventHow;
  readonly id: number;
  readonly on: Date;
  readonly people: readonly PersonRef[];
  readonly state: EventState;
  readonly thread?: ThreadRef | null;
  /** How it went. */
  readonly told?: ConversationView | null;
  readonly via?: string | null;
  readonly what: string;
}

export interface EventDidNotHappenInput {
  readonly event: number;
}

/** How they will meet. */
export type EventHow = "in_person" | "call" | "video";

export interface EventRef {
  readonly at?: Time | null;
  readonly id: number;
  readonly what: string;
  /** The others who come, by first name. */
  readonly with: string;
}

/** What there is to say about an event at a moment. */
export type EventState = "ahead" | "over" | "logged" | "missed";

export interface EventView {
  readonly at?: Time | null;
  /** The conversation that tells how it went. */
  readonly conversation?: number | null;
  /** `Thu 24 Dec`. */
  readonly day: string;
  /** `Ended 15:30`, once it is over and nobody said how it went. */
  readonly ended?: string | null;
  readonly how: EventHow;
  readonly id: number;
  readonly on: Date;
  readonly people: readonly PersonRef[];
  readonly state: EventState;
  readonly thread?: ThreadRef | null;
  readonly via?: string | null;
  readonly what: string;
}

/** What a line of a profile is about. */
export type FactKind = "skill" | "language" | "family" | "interest" | "good_to_know" | "about" | "keep_in_mind";

export interface FactView {
  readonly entry: number;
  readonly label?: string;
  readonly text: string;
  readonly via?: string | null;
}

export interface FindNamesInput {
  readonly kind: NameKind;
  /** 5 when it is not said. */
  readonly limit?: number | null;
  /** What was typed so far. */
  readonly text?: string;
}

/** The first conversation of someone who is being added. */
export interface FirstConversation {
  readonly how: How;
  /** Today when it is not said. */
  readonly on?: Date | null;
  readonly said?: string;
}

/** How much each one holds the network together. */
export interface ForceList {
  /** The same for the organizations. None when they are not shown. */
  readonly organizations: readonly ForceView[];
  /** Everyone who is linked, whoever has the most links first. */
  readonly people: readonly ForceView[];
}

export interface ForceView {
  /** How often they stand on the shortest way between two others: 100 is whoever does so most. */
  readonly bridge: number;
  readonly id: number;
  /** How many they are linked to. */
  readonly links: number;
  /** How few steps they are from everyone else: 100 is whoever is nearest to all. */
  readonly reach: number;
}

export interface FoundNames {
  readonly found: readonly Suggestion[];
  /** Whether one is called exactly what was typed. If not, the name can be added. */
  readonly same: boolean;
}

export interface GetCalendarInput {
  /** A day of the period. Today when it is not said. */
  readonly on?: Date | null;
  /** `month`, `two_weeks`, `week`, or `list` for only the days that hold something. */
  readonly view?: CalendarView;
}

export interface GetConversationInput {
  readonly conversation: number;
}

export interface GetEventInput {
  readonly event: number;
}

export interface GetNetworkInput {
  /** The organizations are shown too. Two people who only share one are then each linked to it, and not to each other. */
  readonly organizations?: boolean;
}

export interface GetOrganizationInput {
  /** By id or name. */
  readonly organization: Ref;
}

export interface GetPersonInput {
  /** By id or name. */
  readonly person: Ref;
}

export interface GetPromiseInput {
  readonly promise: number;
}

export interface GetThreadInput {
  /** By id or title. */
  readonly thread: Ref;
}

export interface GetTodayInput {
  /** How many people to contact, 50 when it is not said. `counts` always has them all. */
  readonly limit?: number | null;
}

export interface Group {
  readonly hits: readonly Hit[];
  readonly kind: GroupKind;
  /** How many there are in all. */
  readonly total: number;
}

/** What search looks through, in the order the groups are shown. */
export type GroupKind = "organizations" | "people" | "threads" | "promises" | "conversations" | "profiles";

/** Someone on a line of a list. */
export interface Here {
  /** The colour of the first circle. Nothing for someone in none. */
  readonly colour?: Colour | null;
  readonly first_name: string;
  readonly id: number;
  readonly initials: string;
  readonly last?: ConversationView | null;
  readonly name: string;
  readonly next?: NextView | null;
  readonly ring?: RingView | null;
  /** `VP Engineering, Norvia`. */
  readonly role: string;
  /** What they do there. */
  readonly title: string;
}

/** One thing found, and where it leads. */
export interface Hit {
  /** The colour of the first circle of a person. */
  readonly colour?: Colour | null;
  /** The day of a conversation: `9 Dec`. */
  readonly day?: string | null;
  /** At the end of the line: `today`, `in 42 d`, `open`, `by 8 Jan`, `3 people`. */
  readonly end: string;
  /** What opens: a person, an organization, a thread, or a conversation or promise of a person. */
  readonly entity: Entity;
  readonly id: number;
  /** The mark on the line, for a person or an organization. */
  readonly initials?: string | null;
  /** The page it is on, for a promise or a conversation: its person. */
  readonly person?: number | null;
  /** What stands beside or under it, with the words found. */
  readonly text: readonly Part[];
  readonly title: readonly Part[];
}

/** How they talked. */
export type How = "call" | "in_person" | "message" | "email";

export interface KeepPromiseInput {
  readonly promise: number;
}

export interface LastTalked {
  readonly day: string;
  readonly how_text: string;
  readonly on: Date;
  readonly with: PersonRef;
}

/** An event or a birthday later this week. */
export interface LaterView {
  readonly birthday?: PersonRef | null;
  /** `Thu 24 Dec`. */
  readonly day: string;
  readonly event?: EventView | null;
  readonly on: Date;
  /** `Yasmine Tazi’s birthday`, or what the event is. */
  readonly text: string;
}

export interface LetGoPromiseInput {
  readonly promise: number;
}

export interface LinkList {
  /** The strongest first, and the organizations at the end. */
  readonly links: readonly LinkedTo[];
}

/** Whom or what someone is linked to: a person or an organization. */
export interface LinkedTo {
  readonly organization?: OrganizationRef | null;
  readonly person?: PersonRef | null;
  readonly weight: Weight;
  /** `Together 5 times, last on 10 Dec · both in The spring concert`. */
  readonly why: string;
}

/** The input of an operation that asks for nothing. */
export type ListAgentsInput = Readonly<Record<string, never>>;

/** The input of an operation that asks for nothing. */
export type ListCirclesInput = Readonly<Record<string, never>>;

/** The part of a list to answer with. */
export interface ListConversationsInput {
  /** How many lines, 50 when it is not said, 5000 at most. */
  readonly limit?: number | null;
  /** How many lines to pass over. */
  readonly offset?: number | null;
  /** Only the ones with someone who was at this organization at the time. */
  readonly organization?: Ref | null;
  /** Only the ones with this person. */
  readonly person?: Ref | null;
  /** Only the ones that are part of this thread. */
  readonly thread?: Ref | null;
}

export interface ListForcesInput {
  /** The organizations are shown too. Two people who only share one are then each linked to it, and not to each other. */
  readonly organizations?: boolean;
}

export interface ListLinksInput {
  /** The organizations are shown too, after the people. Two people who only share one are then not linked to each other. */
  readonly organizations?: boolean;
  /** By id or name. */
  readonly person: Ref;
}

/** The part of a list to answer with. */
export interface ListOrganizationsInput {
  /** Part of a name or a city. */
  readonly filter?: string;
  /** How many lines, 50 when it is not said, 5000 at most. */
  readonly limit?: number | null;
  /** How many lines to pass over. */
  readonly offset?: number | null;
  readonly sort?: OrganizationOrder;
}

/** The part of a list to answer with. */
export interface ListPeopleInput {
  /** Only the people of this circle, by id or name. */
  readonly circle?: Ref | null;
  /** Part of a name, a role or an organization. */
  readonly filter?: string;
  /** How many lines, 50 when it is not said, 5000 at most. */
  readonly limit?: number | null;
  /** How many lines to pass over. */
  readonly offset?: number | null;
  readonly sort?: PeopleOrder;
}

/** The part of a list to answer with. */
export interface ListPromisesInput {
  /** How many lines, 50 when it is not said, 5000 at most. */
  readonly limit?: number | null;
  /** How many lines to pass over. */
  readonly offset?: number | null;
  /** Only the ones he owes (`you`) or is owed (`them`). */
  readonly owes?: Owes | null;
  /** Only the ones with this person. */
  readonly person?: Ref | null;
  readonly tab?: PromiseTab;
}

export interface ListThreadsInput {
  readonly tab?: ThreadTab;
}

export interface Log {
  /** The newest first. */
  readonly changes: readonly LogLine[];
}

export interface LogConversationInput {
  /** The event it tells about. Found by itself when there is one that day with the same people. */
  readonly event?: number | null;
  readonly how: How;
  readonly keep_in_mind?: readonly ToKeep[];
  /** The open promises that turned out to be kept, by id. */
  readonly kept?: readonly number[];
  /** The names of people who are not there yet: they are added. */
  readonly new_people?: readonly string[];
  /** Today when it is not said. */
  readonly on?: Date | null;
  /** The promises made in it. */
  readonly promises?: readonly NewPromise[];
  /** A line or two is enough. */
  readonly said?: string;
  /** The thread it is part of, by id or title. */
  readonly thread?: Ref | null;
  /** Who it was with, by id or name. */
  readonly with?: readonly Ref[];
}

export interface LogInput {
  /** How many, 20 when it is not said. */
  readonly limit?: number | null;
}

export interface LogLine {
  readonly did: string;
  readonly reason?: string | null;
  readonly version: number;
  /** The name of the agent that made it. */
  readonly via?: string | null;
  /** `today 14:10`. */
  readonly when: string;
}

export interface MarkCheckedInput {
  /** The records to mark, by id. All of them when none is given. */
  readonly records?: readonly number[];
}

/** An event of today, with who comes. One that is over asks how it went. */
export interface Meeting {
  readonly event: EventView;
  /** The last conversation with any of them. */
  readonly last?: ConversationView | null;
  readonly people: readonly PersonLine[];
  /** What he promised them for when they next talk. */
  readonly promises: readonly ToBringUp[];
  readonly threads: readonly ThreadRef[];
}

/** A day and a time, as 2026-12-15T14:30. */
export type Moment = string;

export type NameKind = "people" | "organizations";

export interface NetworkPerson {
  readonly circles: readonly number[];
  readonly id: number;
  readonly initials: string;
  readonly name: string;
}

/** Everyone, and who is linked to whom. */
export interface NetworkView {
  /** Between two people: the number of each. */
  readonly links: Ties;
  /** The organizations somebody has or had a role at, or studied at. */
  readonly organizations: readonly OrganizationRef[];
  /** Everyone, in the order he added them, those with no link too. */
  readonly people: readonly NetworkPerson[];
  /** Between a person and an organization, in this order, whether the organizations are shown or not. `plain` is a role they have now, and `faint` one that ended or a study. */
  readonly places: Ties;
}

/** A promise made in a conversation. */
export interface NewPromise {
  /** A day, or nothing for "when you next talk". */
  readonly due?: Date | null;
  /** `you` when he owes it, `them` when it is owed to him. */
  readonly owes: Owes;
  /** Whose it is, when there were several people. */
  readonly person?: Ref | null;
  readonly what: string;
}

/** Someone's next contact before and after a write. */
export interface NextContact {
  readonly after?: Date | null;
  readonly before?: Date | null;
  readonly name: string;
  readonly person: number;
  /** The rhythm it follows after the write, and where that comes from. */
  readonly rhythm: RhythmView;
  /** `21 Jan`, or `no rhythm`. */
  readonly text: string;
}

export interface NextThere {
  /** The time, when it is an event that has one. */
  readonly at?: Time | null;
  /** `Thu 24 Dec` when it is an event, `24 Dec` otherwise. */
  readonly day: string;
  readonly delay: string;
  readonly on: Date;
  readonly with: PersonRef;
}

/** The next contact with someone. */
export interface NextView {
  /** `24 Dec`. */
  readonly day: string;
  /** `in 2 days`, `today`, `3 days late`. */
  readonly delay: string;
  /** The event that stands in for it. */
  readonly event?: EventRef | null;
  /** How many days late, 0 when it is not. */
  readonly late: number;
  readonly on: Date;
  /** `in 2 d`, `today`, `3 d late`. */
  readonly short: string;
}

export type OrganizationKind = "company" | "school" | "association" | "public_body";

/** An organization on a line of a list. */
export interface OrganizationLine {
  readonly id: number;
  readonly initials: string;
  readonly kind: OrganizationKind;
  readonly last?: Said | null;
  /** `Software · Montréal`. */
  readonly line: string;
  readonly name: string;
  readonly open_threads: number;
  /** Who is there now, or who studied there when nobody is. */
  readonly people: readonly PersonRef[];
  /** `Nadia, Adil and Kenza`, `Karim and Reda studied here`. */
  readonly people_text: string;
}

export interface OrganizationList {
  readonly everything: number;
  readonly organizations: readonly OrganizationLine[];
  readonly total: number;
}

export type OrganizationOrder = "last_conversation" | "name";

export interface OrganizationRef {
  readonly id: number;
  readonly initials: string;
  readonly name: string;
}

/** An organization's page: its card, its people, what was said and what is known about it. */
export interface OrganizationView {
  readonly about?: FactView | null;
  readonly address: string;
  /** Who had one, or studied there. */
  readonly before: readonly Before[];
  readonly city: string;
  readonly conversations: readonly ConversationView[];
  readonly conversations_total: number;
  readonly good_to_know: readonly FactView[];
  /** Who has a role there now. */
  readonly here: readonly Here[];
  readonly id: number;
  readonly initials: string;
  readonly keep_in_mind: readonly FactView[];
  readonly kind: OrganizationKind;
  /** `Company`. */
  readonly kind_text: string;
  readonly last?: Said | null;
  readonly last_talked?: LastTalked | null;
  /** `Software · Montréal`. */
  readonly line: string;
  readonly linkedin: string;
  readonly linkedin_link?: string | null;
  readonly name: string;
  readonly next_contact?: NextThere | null;
  readonly open_threads: number;
  /** Who is there now, or who studied there when nobody is. */
  readonly people: readonly PersonRef[];
  /** `Nadia, Adil and Kenza`, `Karim and Reda studied here`. */
  readonly people_text: string;
  /** The open promises with the people there now, the soonest first. */
  readonly promises: readonly PromiseView[];
  readonly sector: string;
  readonly size: string;
  /** The open threads that name it. */
  readonly threads: readonly ThreadRef[];
  readonly via?: string | null;
  readonly website: string;
  readonly website_link?: string | null;
  /** The same for its card while he knows nobody there: why it is here, with the people it names. */
  readonly why_here: readonly Part[];
}

/** How a thread ended. */
export type Outcome = "landed" | "not_landed" | "dropped";

/** Who owes a promise: he does, or the person. */
export type Owes = "you" | "them";

/** Part of a text: plain, a word that was searched for, or a name that leads to someone. */
export interface Part {
  readonly hit?: boolean;
  readonly person?: number | null;
  readonly text: string;
}

/** A year, as 2023, or a month, as 2026-11. */
export type Partial = string;

export interface PauseAgentInput {
  readonly agent: number;
}

export interface PeopleList {
  /** How many there are in all, before the filter. */
  readonly everyone: number;
  readonly people: readonly PersonLine[];
  /** How many fit the circle and the filter. */
  readonly total: number;
}

export type PeopleOrder = "name" | "last_conversation" | "next_contact";

/** Someone on a line of a list. */
export interface PersonLine {
  /** The colour of the first circle. Nothing for someone in none. */
  readonly colour?: Colour | null;
  readonly first_name: string;
  readonly id: number;
  readonly initials: string;
  readonly name: string;
  readonly next?: NextView | null;
  readonly ring?: RingView | null;
  /** `VP Engineering, Norvia`. */
  readonly role: string;
}

/** Someone, in the least room: enough to draw the initials and to say the name. */
export interface PersonRef {
  /** The colour of the first circle. Nothing for someone in none. */
  readonly colour?: Colour | null;
  readonly first_name: string;
  readonly id: number;
  readonly initials: string;
  readonly name: string;
}

/** A person's page: the card, what is between them and him, and the profile. */
export interface PersonView {
  /** The day "Wait a week" would move it to. Nothing when there is nothing to move. */
  readonly a_week_later?: Date | null;
  readonly added_on: Date;
  readonly address: string;
  readonly channel?: ChannelView | null;
  readonly circles: readonly CircleRef[];
  readonly city: string;
  /** The colour of the first circle. Nothing for someone in none. */
  readonly colour?: Colour | null;
  /** The latest ones. */
  readonly conversations: readonly ConversationView[];
  readonly conversations_total: number;
  readonly first_name: string;
  readonly how_met: string;
  /** The same, with the names of his people as links. */
  readonly how_met_parts: readonly Part[];
  readonly id: number;
  readonly initials: string;
  readonly keep_in_mind: readonly FactView[];
  readonly last?: ConversationView | null;
  readonly linkedin: string;
  readonly linkedin_link?: string | null;
  readonly name: string;
  readonly next?: NextView | null;
  readonly profile: Profile;
  /** The open promises on both sides, the soonest first. */
  readonly promises: readonly PromiseView[];
  readonly rhythm: RhythmView;
  readonly ring?: RingView | null;
  /** `VP Engineering, Norvia`. */
  readonly role: string;
  /** The open threads they are in. */
  readonly threads: readonly ThreadRef[];
  readonly via?: string | null;
  /** The day "Wait a week" moved the next contact to, while it holds. */
  readonly waits_until?: Date | null;
  /** The role that says who they are. */
  readonly works?: Works | null;
}

/** Where a role or a study was. */
export interface PlaceView {
  readonly name: string;
  /** Nothing for a name kept as text. */
  readonly organization?: number | null;
}

export interface Problem {
  readonly candidates?: readonly Candidate[];
  readonly code: Code;
  readonly message: string;
  readonly next?: string | null;
}

export interface Profile {
  readonly about?: FactView | null;
  readonly birthday?: BirthdayView | null;
  readonly family: readonly FactView[];
  readonly good_to_know: readonly FactView[];
  readonly interests: readonly FactView[];
  readonly languages: readonly FactView[];
  /** The running ones first, then the latest. */
  readonly roles: readonly EntryView[];
  readonly skills: readonly FactView[];
  readonly studies: readonly EntryView[];
}

export interface PromiseLists {
  readonly kept: number;
  readonly open: number;
  readonly promised_to_you: readonly PromiseView[];
  readonly promised_to_you_total: number;
  readonly you_promised: readonly PromiseView[];
  readonly you_promised_total: number;
}

export type PromiseState = "open" | "kept" | "let_go";

export type PromiseTab = "open" | "kept";

export interface PromiseView {
  /** `by 24 Dec`, `when you next talk`. */
  readonly by: string;
  /** `kept 18 Dec`, `let go 9 Dec`. */
  readonly closed?: string | null;
  readonly closed_on?: Date | null;
  /** `in 2 days`, `3 days late`. Nothing when no day can be told, or once it is closed. */
  readonly delay?: string | null;
  /** The day he gave it. Nothing for "when you next talk". */
  readonly due?: Date | null;
  /** The day it is due as things stand: its own, or the next contact. */
  readonly falls_on?: Date | null;
  readonly id: number;
  readonly late: boolean;
  readonly owes: Owes;
  readonly people: readonly PersonRef[];
  readonly state: PromiseState;
  readonly thread?: ThreadRef | null;
  readonly via?: string | null;
  readonly what: string;
  /** `You promised Karim`, `Karim promised`, `Samir promised you`. */
  readonly who: string;
}

/** Something an agent recorded that he has not checked. */
export interface Recorded {
  readonly agent: string;
  readonly at: Moment;
  readonly entity: Entity;
  readonly id: number;
  /** What came with it: `New promise: send an outline of the talk, by 5 Jan`, `New person`. */
  readonly news: readonly string[];
  readonly organization?: OrganizationRef | null;
  readonly people: readonly PersonRef[];
  readonly text: string;
  /** Whom or what it is about. */
  readonly title: string;
  /** `today 14:10`. */
  readonly when: string;
}

/** How an input names a record: by its number, or by its name. */
export type Ref = number | string;

export interface RemoveAgentInput {
  readonly agent: number;
}

export interface RemoveConversationInput {
  readonly conversation: number;
}

export interface RemoveEntryInput {
  /** The number of a role, a study or a fact. */
  readonly entry: number;
  readonly organization?: Ref | null;
  readonly person?: Ref | null;
}

export interface RemoveEventInput {
  readonly event: number;
}

export interface RemovePromiseInput {
  readonly promise: number;
}

export interface RemoveRecordedInput {
  readonly record: number;
}

export interface ReopenPromiseInput {
  readonly promise: number;
}

export interface ReopenThreadInput {
  readonly thread: Ref;
}

export interface ResumeAgentInput {
  readonly agent: number;
}

/** A rhythm in words, and where it comes from. */
export interface RhythmView {
  readonly days?: number | null;
  /** `from Clients`, `their own`. */
  readonly from: string;
  /** Whether it was set for them alone. */
  readonly own: boolean;
  /** `Every 30 days`, `No rhythm`. */
  readonly text: string;
}

export type RingState = "ahead" | "today" | "late";

/** The ring around the initials. `share` is what is gone of the time when it is ahead, and the second lap when it is late, from 0 to 1. */
export interface RingView {
  readonly share: number;
  readonly state: RingState;
}

/** The last thing said, on the line of a thread or of an organization. */
export interface Said {
  readonly day: string;
  readonly on: Date;
  readonly text: string;
  /** The first name of who said it. */
  readonly who: string;
}

export interface SearchInput {
  /** Only this group. */
  readonly group?: GroupKind | null;
  /** How many of each group, 5 when it is not said, 200 at most. */
  readonly limit?: number | null;
  /** The words to look for. Each has to begin a word; capitals and accents do not count. */
  readonly text: string;
}

export interface SearchResults {
  readonly groups: readonly Group[];
}

export interface SetBirthdayInput {
  /** `03-14`, or `1984-03-14` when the year is known. Null takes it away. */
  readonly birthday?: Birthday | null;
  readonly person: Ref;
}

export interface SetRhythmInput {
  /** Contact them every so many days, whatever their circles say. */
  readonly every?: number | null;
  /** Never put them on Today, whatever their circles say. */
  readonly never?: boolean;
  readonly person: Ref;
}

export interface SlotView {
  readonly event: number;
  /** Which of the `lanes` beside each other it stands in, from 0. */
  readonly lane: number;
  readonly lanes: number;
  /** How far down the hours it starts, from 0 to 1. */
  readonly top: number;
}

export interface StartThreadInput {
  readonly about?: string;
  /** Contact its people every 7, 14 or 30 days while it is open. */
  readonly every?: number | null;
  /** The organization is another one than those with a name like it. */
  readonly new_organization?: boolean;
  /** The organization it concerns, by id or name. A name that is not there yet adds it. */
  readonly organization?: Ref | null;
  /** What he is trying to land. */
  readonly title: string;
  /** Its people, by id or name. */
  readonly with: readonly Ref[];
}

export interface Status {
  readonly backups: Backups;
  readonly counts: Counts;
  /** The file of the address book. */
  readonly file: string;
  /** The program that has it open, by its whole path: what an agent runs with `mcp`. */
  readonly program: string;
  /** How many changes were made to it. */
  readonly version: number;
}

/** The input of an operation that asks for nothing. */
export type StatusInput = Readonly<Record<string, never>>;

/** An organization or a person as a suggestion under a field. */
export interface Suggestion {
  /** The colour of the first circle of a person. */
  readonly colour?: Colour | null;
  readonly id: number;
  readonly initials: string;
  /** `Road freight · Casablanca · 3 people`, or a role. */
  readonly line: string;
  readonly name: string;
  /** Whether it is called exactly what was typed. */
  readonly same: boolean;
}

export interface ThreadLine {
  readonly ended?: EndingView | null;
  readonly id: number;
  /** The last thing said that is part of it. */
  readonly last?: Said | null;
  readonly open_promises: number;
  readonly people: readonly PersonRef[];
  /** `Karim Benali and Samir Ouazzani`, or first names when there are more. */
  readonly people_text: string;
  readonly title: string;
}

export interface ThreadList {
  readonly closed: number;
  readonly open: number;
  readonly threads: readonly ThreadLine[];
}

export interface ThreadRef {
  readonly id: number;
  readonly open: boolean;
  readonly title: string;
}

export type ThreadTab = "open" | "closed";

export interface ThreadView {
  readonly about: string;
  readonly conversations: readonly ConversationView[];
  readonly conversations_total: number;
  readonly ended?: EndingView | null;
  /** The events still ahead. */
  readonly events: readonly EventView[];
  /** The rhythm it gives its people while it is open, in days. */
  readonly every?: number | null;
  readonly id: number;
  /** `since 12 Nov · 4 conversations`. */
  readonly line: string;
  readonly open: boolean;
  readonly open_promises: number;
  readonly organization?: OrganizationRef | null;
  /** `Software · Montréal`. */
  readonly organization_line: string;
  readonly people: readonly PersonLine[];
  /** The ones made in it, the open ones first. */
  readonly promises: readonly PromiseView[];
  readonly since: Date;
  readonly title: string;
}

/** Links by how much the records say of them. Ten years have many thousand, so each is two numbers. */
export interface Ties {
  readonly faint: readonly (readonly [number, number])[];
  readonly plain: readonly (readonly [number, number])[];
  readonly strong: readonly (readonly [number, number])[];
}

/** A time of the day, as 15:00. */
export type Time = string;

/** A promise he made, on the line of whom he is about to talk to. */
export interface ToBringUp {
  /** `by 24 Dec`, `when you next talk`. */
  readonly by: string;
  /** `kept 18 Dec`, `let go 9 Dec`. */
  readonly closed?: string | null;
  readonly closed_on?: Date | null;
  /** `in 2 days`, `3 days late`. Nothing when no day can be told, or once it is closed. */
  readonly delay?: string | null;
  /** The day he gave it. Nothing for "when you next talk". */
  readonly due?: Date | null;
  /** The day it is due as things stand: its own, or the next contact. */
  readonly falls_on?: Date | null;
  readonly id: number;
  readonly late: boolean;
  /** `You promised: bring the score`, and `You promised Nora: bring the score` where several people come. */
  readonly line: string;
  readonly owes: Owes;
  readonly people: readonly PersonRef[];
  readonly state: PromiseState;
  readonly thread?: ThreadRef | null;
  readonly via?: string | null;
  readonly what: string;
  /** `You promised Karim`, `Karim promised`, `Samir promised you`. */
  readonly who: string;
}

/** Someone on a line of a list. */
export interface ToContact {
  /** The colour of the first circle. Nothing for someone in none. */
  readonly colour?: Colour | null;
  readonly first_name: string;
  readonly id: number;
  readonly initials: string;
  readonly last?: ConversationView | null;
  readonly name: string;
  readonly next?: NextView | null;
  readonly promises: readonly ToBringUp[];
  readonly ring?: RingView | null;
  /** `VP Engineering, Norvia`. */
  readonly role: string;
  readonly threads: readonly ThreadRef[];
}

/** Something to keep in mind about someone. */
export interface ToKeep {
  readonly person?: Ref | null;
  readonly text: string;
}

export interface TodayView {
  readonly coming_up: readonly PersonLine[];
  readonly counts: CountsView;
  readonly date: Date;
  /** `Tue 22 Dec 2026`. */
  readonly day: string;
  readonly later: readonly LaterView[];
  /** The promises due this week, late ones included. */
  readonly promises: readonly PromiseView[];
  readonly recorded: readonly Recorded[];
  readonly to_contact: readonly ToContact[];
  readonly to_meet: readonly Meeting[];
}

export interface WaitAWeekInput {
  readonly person: Ref;
}

/** How much the records say of a link. */
export type Weight = "faint" | "plain" | "strong";

export interface Works {
  readonly at?: PlaceView | null;
  readonly entry: number;
  readonly title: string;
}

export interface WriteResult {
  /** What it did, in a sentence. */
  readonly did: string;
  readonly dry_run: boolean;
  /** The key of an agent that was just added. It is never shown again. */
  readonly key?: string | null;
  /** The next contact of each person it concerned, before and after. */
  readonly next_contacts: readonly NextContact[];
  /** What to know beside the sentence. */
  readonly notes: readonly string[];
  /** What it did to each record, when it was asked for. */
  readonly patch?: readonly unknown[] | null;
  /** The record it made or changed. Nothing for one that a dry run would make. */
  readonly record?: number | null;
  /** The version of the address book after it. */
  readonly version: number;
}

/** Every read: what it is asked and what it answers. */
export interface Reads {
  find_names: { input: FindNamesInput; result: FoundNames };
  get_calendar: { input: GetCalendarInput; result: CalendarPage };
  get_conversation: { input: GetConversationInput; result: ConversationDetail };
  get_event: { input: GetEventInput; result: EventDetail };
  get_network: { input: GetNetworkInput; result: NetworkView };
  get_organization: { input: GetOrganizationInput; result: OrganizationView };
  get_person: { input: GetPersonInput; result: PersonView };
  get_promise: { input: GetPromiseInput; result: PromiseView };
  get_thread: { input: GetThreadInput; result: ThreadView };
  get_today: { input: GetTodayInput; result: TodayView };
  list_agents: { input: ListAgentsInput; result: AgentList };
  list_circles: { input: ListCirclesInput; result: CircleList };
  list_conversations: { input: ListConversationsInput; result: ConversationList };
  list_forces: { input: ListForcesInput; result: ForceList };
  list_links: { input: ListLinksInput; result: LinkList };
  list_organizations: { input: ListOrganizationsInput; result: OrganizationList };
  list_people: { input: ListPeopleInput; result: PeopleList };
  list_promises: { input: ListPromisesInput; result: PromiseLists };
  list_threads: { input: ListThreadsInput; result: ThreadList };
  search: { input: SearchInput; result: SearchResults };
}

/** Every write and what it is asked. All of them answer with a `WriteResult`. */
export interface Writes {
  add_agent: AddAgentInput;
  add_circle: AddCircleInput;
  add_event: AddEventInput;
  add_fact: AddFactInput;
  add_organization: AddOrganizationInput;
  add_person: AddPersonInput;
  add_promise: AddPromiseInput;
  add_role: AddRoleInput;
  add_study: AddStudyInput;
  close_thread: CloseThreadInput;
  delete_circle: DeleteCircleInput;
  delete_organization: DeleteOrganizationInput;
  delete_person: DeletePersonInput;
  edit_agent: EditAgentInput;
  edit_circle: EditCircleInput;
  edit_conversation: EditConversationInput;
  edit_event: EditEventInput;
  edit_fact: EditFactInput;
  edit_organization: EditOrganizationInput;
  edit_person: EditPersonInput;
  edit_promise: EditPromiseInput;
  edit_role: EditRoleInput;
  edit_study: EditStudyInput;
  edit_thread: EditThreadInput;
  event_did_not_happen: EventDidNotHappenInput;
  keep_promise: KeepPromiseInput;
  let_go_promise: LetGoPromiseInput;
  log_conversation: LogConversationInput;
  mark_checked: MarkCheckedInput;
  pause_agent: PauseAgentInput;
  remove_agent: RemoveAgentInput;
  remove_conversation: RemoveConversationInput;
  remove_entry: RemoveEntryInput;
  remove_event: RemoveEventInput;
  remove_promise: RemovePromiseInput;
  remove_recorded: RemoveRecordedInput;
  reopen_promise: ReopenPromiseInput;
  reopen_thread: ReopenThreadInput;
  resume_agent: ResumeAgentInput;
  set_birthday: SetBirthdayInput;
  set_rhythm: SetRhythmInput;
  start_thread: StartThreadInput;
  wait_a_week: WaitAWeekInput;
}

/** Where each write goes. A part in braces is a field of its input. No read leaves the page. */
export const ROUTES: Readonly<
  Record<keyof Writes, { readonly method: string; readonly path: string }>
> = {
  add_agent: { method: "POST", path: "/v1/agents" },
  add_circle: { method: "POST", path: "/v1/circles" },
  add_event: { method: "POST", path: "/v1/events" },
  add_fact: { method: "POST", path: "/v1/facts" },
  add_organization: { method: "POST", path: "/v1/organizations" },
  add_person: { method: "POST", path: "/v1/people" },
  add_promise: { method: "POST", path: "/v1/promises" },
  add_role: { method: "POST", path: "/v1/people/{person}/roles" },
  add_study: { method: "POST", path: "/v1/people/{person}/studies" },
  close_thread: { method: "POST", path: "/v1/threads/{thread}/close" },
  delete_circle: { method: "DELETE", path: "/v1/circles/{circle}" },
  delete_organization: { method: "DELETE", path: "/v1/organizations/{organization}" },
  delete_person: { method: "DELETE", path: "/v1/people/{person}" },
  edit_agent: { method: "PATCH", path: "/v1/agents/{agent}" },
  edit_circle: { method: "PATCH", path: "/v1/circles/{circle}" },
  edit_conversation: { method: "PATCH", path: "/v1/conversations/{conversation}" },
  edit_event: { method: "PATCH", path: "/v1/events/{event}" },
  edit_fact: { method: "PATCH", path: "/v1/facts/{entry}" },
  edit_organization: { method: "PATCH", path: "/v1/organizations/{organization}" },
  edit_person: { method: "PATCH", path: "/v1/people/{person}" },
  edit_promise: { method: "PATCH", path: "/v1/promises/{promise}" },
  edit_role: { method: "PATCH", path: "/v1/people/{person}/roles/{entry}" },
  edit_study: { method: "PATCH", path: "/v1/people/{person}/studies/{entry}" },
  edit_thread: { method: "PATCH", path: "/v1/threads/{thread}" },
  event_did_not_happen: { method: "POST", path: "/v1/events/{event}/missed" },
  keep_promise: { method: "POST", path: "/v1/promises/{promise}/keep" },
  let_go_promise: { method: "POST", path: "/v1/promises/{promise}/let-go" },
  log_conversation: { method: "POST", path: "/v1/conversations" },
  mark_checked: { method: "POST", path: "/v1/recorded/checked" },
  pause_agent: { method: "POST", path: "/v1/agents/{agent}/pause" },
  remove_agent: { method: "DELETE", path: "/v1/agents/{agent}" },
  remove_conversation: { method: "DELETE", path: "/v1/conversations/{conversation}" },
  remove_entry: { method: "DELETE", path: "/v1/entries/{entry}" },
  remove_event: { method: "DELETE", path: "/v1/events/{event}" },
  remove_promise: { method: "DELETE", path: "/v1/promises/{promise}" },
  remove_recorded: { method: "DELETE", path: "/v1/recorded/{record}" },
  reopen_promise: { method: "POST", path: "/v1/promises/{promise}/reopen" },
  reopen_thread: { method: "POST", path: "/v1/threads/{thread}/reopen" },
  resume_agent: { method: "POST", path: "/v1/agents/{agent}/resume" },
  set_birthday: { method: "PUT", path: "/v1/people/{person}/birthday" },
  set_rhythm: { method: "PUT", path: "/v1/people/{person}/rhythm" },
  start_thread: { method: "POST", path: "/v1/threads" },
  wait_a_week: { method: "POST", path: "/v1/people/{person}/wait" },
};
