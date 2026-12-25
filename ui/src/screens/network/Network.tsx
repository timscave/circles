import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { organizationAt, personAt } from "../../frame/addresses";
import { useFrame } from "../../frame/FrameData";
import { useKeys } from "../../frame/keys";
import { useKept } from "../../frame/useKept";
import { useOver } from "../../frame/useOver";
import { Button, LinkButton } from "../../parts/Button";
import { EmptyState } from "../../parts/EmptyState";
import { Icon } from "../../parts/Icon";
import { PageHeader } from "../../parts/PageHeader";
import { useRead } from "../../store";
import { Chosen } from "./Chosen";
import { Find, useFound } from "./Find";
import { Forces, forcesOf, MEASURES } from "./Forces";
import { counted, type Net, type Node, netOf, noteOf } from "./net";
import { Picture, type Told } from "./Picture";
import { Show } from "./Show";
import "./Network.css";

const YES = "yes";
/** One press of a key or of a button. */
const STEP = 1.25;

/** Who among his people is linked to whom. */
export function Network() {
  const { kept, keep } = useKept();
  const { linkTo } = useOver();
  const navigate = useNavigate();
  const { circles } = useFrame();
  const organizations = kept("organizations") === YES;
  const alone = kept("alone") === YES;
  const hide = kept("hide");
  const measure = MEASURES.find(({ id }) => id === kept("force"))?.id;

  const [typed, setTyped] = useState("");
  const [pointed, setPointed] = useState<string>();
  const [isUndrawn, setUndrawn] = useState(false);
  const [said, say] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const told = useRef<Told>(null);
  /** What is done once the one he chose is drawn. */
  const next = useRef<{ readonly key: string; readonly isFound: boolean }>(null);
  /** Where the focus goes back to when the card closes. */
  const cameFrom = useRef<"find" | "picture">("picture");

  const { data } = useRead("get_network", { organizations });
  const asked = kept("chosen");
  const hidden = useMemo(() => new Set(hide.split(",").filter(Boolean)), [hide]);
  const net = useMemo(
    () =>
      data && netOf(data, circles, { hidden, organizations, alone, chosen: asked || undefined }),
    [data, circles, hidden, organizations, alone, asked],
  );
  const chosen = net?.all.get(asked);
  const isMeasured = measure !== undefined || chosen !== undefined;
  const { data: list } = useRead("list_forces", isMeasured ? { organizations } : undefined);
  const forces = useMemo(() => list && measure && forcesOf(list, measure), [list, measure]);
  const marks = useMemo(
    () =>
      net?.drawn.map(({ key, name, initials, isOrganization, colour }) => {
        const force = forces && (forces.get(key) ?? { figure: 0, strength: 0 });
        return { name, initials, isOrganization, colour, force };
      }) ?? [],
    [net, forces],
  );
  const found = useFound(typed, organizations);
  const foundKeys = found?.map(({ id }) => `${id}`).join(" ");
  const chosenKey = chosen?.key;
  const light = useMemo(
    () => ({
      chosen: chosenKey,
      found: foundKeys === undefined ? undefined : foundKeys.split(" "),
      pointed,
    }),
    [chosenKey, foundKeys, pointed],
  );

  // After the picture has it.
  useEffect(() => {
    const now = next.current;
    if (!now || now.key !== chosenKey) return;
    next.current = null;
    if (now.isFound) told.current?.centre(now.key);
    else told.current?.bringIn(now.key);
    if (now.isFound) title.current?.focus({ preventScroll: true });
  }, [chosenKey]);

  const choose = (key: string | undefined, from: "find" | "picture" | "card") => {
    setPointed(undefined);
    if (key) next.current = { key, isFound: from !== "picture" };
    if (from !== "card") cameFrom.current = from;
    keep("chosen", key ?? "");
  };
  const close = () => {
    const isInside = title.current?.closest("section")?.contains(document.activeElement);
    choose(undefined, cameFrom.current);
    if (!isInside) return;
    if (cameFrom.current === "find" || !told.current) field.current?.focus();
    else told.current.focus();
  };
  const open = (key: string) => {
    const node = net?.all.get(key);
    if (node) navigate(node.isOrganization ? organizationAt(node.id) : personAt(node.id));
  };
  const zoomIn = () => told.current?.zoomBy(STEP);
  const zoomOut = () => told.current?.zoomBy(1 / STEP);
  const fit = () => told.current?.fit();
  const toFind = () => field.current?.focus();
  useKeys({
    // Where these are on a keyboard, some need Shift.
    "/": toFind,
    "Shift /": toFind,
    "+": zoomIn,
    "Shift +": zoomIn,
    "=": zoomIn,
    "-": zoomOut,
    "0": fit,
    "Shift 0": fit,
    Escape: () => (chosen ? close() : false),
  });
  if (!net) return null;

  if (net.everyone === 0) {
    return (
      <>
        <PageHeader title="Network" />
        <EmptyState
          title="You have added nobody yet."
          action={
            <LinkButton look="main" icon="plus" {...linkTo("person")}>
              Add a person
            </LinkButton>
          }
        />
      </>
    );
  }
  const isEmpty = net.drawn.length === 0;
  return (
    <div className="network">
      <PageHeader title="Network" note={noteOf(net)}>
        <Find
          net={net}
          organizations={organizations}
          typed={typed}
          onType={setTyped}
          found={found}
          field={field}
          onChoose={(key) => choose(key, "find")}
        />
      </PageHeader>
      <div className="network-stage">
        <div className="network-cards">
          <Show
            net={net}
            hidden={hidden}
            organizations={organizations}
            alone={alone}
            onHide={(ids) => keep("hide", ids.join(","))}
            onOrganizations={(shown) => keep("organizations", shown ? YES : "")}
            onAlone={(shown) => keep("alone", shown ? YES : "")}
          />
          <Forces
            net={net}
            measure={measure}
            forces={forces || undefined}
            isShort={chosen !== undefined}
            onMeasure={(id) => keep("force", id)}
            onChoose={(key) => choose(key, "card")}
          />
          {chosen && (
            <Chosen
              node={chosen}
              organizations={organizations}
              force={list?.[chosen.isOrganization ? "organizations" : "people"].find(
                ({ id }) => id === chosen.id,
              )}
              title={title}
              onChoose={(key) => choose(key, "card")}
              onPoint={setPointed}
              onClose={close}
            />
          )}
        </div>
        {!isEmpty && !isUndrawn && (
          <>
            <Picture
              web={net.web}
              marks={marks}
              light={light}
              asked={`${hide} ${organizations} ${alone}`}
              words={wordsOf(net)}
              told={told}
              onChoose={(key, how) => {
                const node = key === undefined ? undefined : net.all.get(key);
                if (how === "arrow" && node) say(saidOf(node));
                choose(key, "picture");
              }}
              onOpen={open}
              onFail={() => setUndrawn(true)}
            />
            <div className="network-zoom">
              <button type="button" aria-label="Zoom out" aria-keyshortcuts="-" onClick={zoomOut}>
                <Icon name="minus" size={14} />
              </button>
              <button type="button" aria-label="Zoom in" aria-keyshortcuts="+" onClick={zoomIn}>
                <Icon name="plus" size={14} />
              </button>
              <button type="button" aria-keyshortcuts="0" onClick={fit}>
                Fit
              </button>
            </div>
          </>
        )}
        {isEmpty && <Nobody net={net} hidden={hidden} onAll={() => keep("hide", "")} />}
        {!isEmpty && isUndrawn && (
          <EmptyState title="The picture cannot be drawn on this machine.">
            Find a person still shows who they are linked to.
          </EmptyState>
        )}
        <p className="unseen" aria-live="polite">
          {said}
        </p>
      </div>
    </div>
  );
}

interface NobodyProps {
  readonly net: Net;
  readonly hidden: ReadonlySet<string>;
  readonly onAll: () => void;
}

/** In the place of a picture with nobody in it. */
function Nobody({ net, hidden, onAll }: NobodyProps) {
  const { linkTo } = useOver();
  if (net.rows.some(({ id }) => hidden.has(id))) {
    return (
      <EmptyState
        title="Nobody is left to show."
        action={<Button onClick={onAll}>Show every circle</Button>}
      />
    );
  }
  return (
    <EmptyState
      title="No two of your people are linked yet."
      action={<LinkButton {...linkTo("log")}>Log a conversation</LinkButton>}
    >
      Two people are linked when a conversation or an event has both of them, when they share a
      thread or an organization, or when one is named in how you met the other.
    </EmptyState>
  );
}

/** "35 people and 47 links. The most linked are Tom Weiss, Nora Blum and Paul Stern." */
function wordsOf({ web, drawn, people }: Net): string {
  const links = counted(web.links.length, "link");
  const most = web.order.slice(0, 3).flatMap((at) => {
    const node = drawn[at];
    return node && node.links > 0 ? [node.name] : [];
  });
  const start = `${counted(people, "person", "people")} and ${links}.`;
  if (most.length === 0) return start;
  if (most.length === 1) return `${start} The most linked is ${most[0]}.`;
  return `${start} The most linked are ${most.slice(0, -1).join(", ")} and ${most.at(-1)}.`;
}

/** "Nora Blum, Music, linked to 8." */
const saidOf = ({ name, circles, links }: Node): string =>
  `${[name, ...circles].join(", ")}, linked to ${links}.`;
