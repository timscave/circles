import { type KeyboardEvent, type RefObject, useEffect, useId, useRef, useState } from "react";
import { NoWebGL } from "./draw/gl";
import { type MarkInWords, markOf, tokensOf } from "./draw/look";
import { type Kept, type Light, Scene, type Way, type Web } from "./draw/scene";

/** Where everyone stood and where he looked from, while the app runs. */
let kept: Kept | undefined;

const tokens = () => tokensOf(document.documentElement);
/** He did not ask for less motion. */
const mayMove = () => window.matchMedia("(prefers-reduced-motion: no-preference)").matches;

/** What the page tells the picture to do. */
export type Told = Pick<Scene, "fit" | "zoomBy" | "centre" | "bringIn"> & { focus(): void };

interface PictureProps {
  readonly web: Web;
  readonly marks: readonly MarkInWords[];
  readonly light: Light;
  /** Another text when he asked for another web. */
  readonly asked: string;
  /** What is in it, for someone who does not see it. */
  readonly words: string;
  readonly told: RefObject<Told | null>;
  /** With the arrows, or with the pointer. */
  readonly onChoose: (key: string | undefined, how: "arrow" | "click") => void;
  readonly onOpen: (key: string) => void;
  /** This machine cannot draw it. */
  readonly onFail: () => void;
}

const WAYS: readonly string[] = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"] satisfies Way[];
const isWay = (key: string): key is Way => WAYS.includes(key);

/** The web itself. What it says can all be reached without it. */
export function Picture(props: PictureProps) {
  const { web, marks, light, asked, words, told } = props;
  const stage = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<Scene>();
  const latest = useRef(props);
  const shown = useRef("");
  const about = useId();
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    let made: Scene;
    try {
      made = new Scene(
        element,
        tokens(),
        mayMove(),
        {
          choose: (key) => latest.current.onChoose(key, "click"),
          open: (key) => latest.current.onOpen(key),
        },
        kept,
      );
    } catch (error) {
      if (!(error instanceof NoWebGL)) throw error;
      latest.current.onFail();
      return;
    }
    setScene(made);
    told.current = {
      fit: () => made.fit(),
      zoomBy: (by) => made.zoomBy(by),
      centre: (key) => made.centre(key),
      bringIn: (key) => made.bringIn(key),
      focus: () => element.focus({ preventScroll: true }),
    };
    return () => {
      kept = made.end();
      told.current = null;
    };
  }, [told]);

  useEffect(() => {
    if (!scene) return;
    const all = tokens();
    scene.show(
      web,
      marks.map((mark) => markOf(mark, all)),
      shown.current !== asked,
    );
    shown.current = asked;
  }, [scene, web, marks, asked]);
  useEffect(() => scene?.setLight(light), [scene, light]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const { chosen } = light;
    if (isWay(event.key)) {
      const next = scene?.nearest(chosen, event.key);
      if (next) props.onChoose(next, "arrow");
    } else if (event.key === "Enter" && chosen) props.onOpen(chosen);
    else return;
    event.preventDefault();
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for fields
    <div
      ref={stage}
      className="network-picture"
      role="group"
      aria-label="Picture"
      aria-describedby={about}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: the arrows go from mark to mark in it
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      <p id={about} className="unseen">
        {words}
      </p>
    </div>
  );
}
