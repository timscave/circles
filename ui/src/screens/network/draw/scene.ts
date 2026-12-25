/**
 * The picture: one web, one camera, the simulation, what draws the marks and what writes the words. A
 * frame is drawn only when something moved.
 *
 * It is outside of React, since a frame changes nothing that a component would draw again for. The page
 * makes one, tells it what to show and what is lit, and ends it, which ends the worker and gives the
 * context back. What it leaves is `Kept`, and the next one starts from there without settling again.
 *
 * At rest nothing runs. The worker stops by itself, and a frame is asked for only while the web moves,
 * the camera is on its way or something steps back. Then the element says `data-picture="rest"`.
 *
 * For someone who asked for less motion the web settles unseen and is drawn once.
 */
import { boundsOf, type Camera, centreOn, ease, fitTo, markZoom, zoomAbout } from "./camera";
import { NoWebGL, type Paint, placesFor, Renderer, SIZES } from "./gl";
import type { HostOut } from "./host";
import { drawLabels } from "./labels";
import { RADIUS, type SceneMark, type Tokens } from "./look";
import { type SimLink, startSim } from "./simLink";

export type Weight = "faint" | "plain" | "strong";

export interface Web {
  /** `p12` or `o4`, which is how a mark keeps its place from one web to the next. */
  readonly keys: readonly string[];
  readonly links: readonly {
    readonly one: number;
    readonly other: number;
    readonly weight: Weight;
  }[];
  /** By how much each is linked, the most first. */
  readonly order: readonly number[];
}

/** What stands out. */
export interface Light {
  readonly chosen: string | undefined;
  /** What is typed in the field finds these. Nothing when nothing is typed. */
  readonly found: readonly string[] | undefined;
  /** The one whose line in the card is pointed at. */
  readonly pointed: string | undefined;
}

export interface Kept {
  readonly places: ReadonlyMap<string, readonly [number, number]>;
  readonly web: Web | undefined;
  readonly camera: Camera;
  readonly isFitted: boolean;
  readonly heat: number;
}

export interface SceneHooks {
  /** A mark was clicked, or the paper beside all of them. */
  choose(key: string | undefined): void;
  open(key: string): void;
}

export type Way = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";

/** How far apart two linked marks rest, from edge to edge and 20 px more. */
const LENGTHS: Readonly<Record<Weight, number>> = { strong: 66, plain: 90, faint: 112 };
const lengthOf = (weight: Weight) => LENGTHS[weight] + 2 * RADIUS - 20;
/** What a mark keeps free around it: half of the room of a name. */
const ROOM = 22;
/** How warm the web is made when it changes, and when someone new comes into it. */
const HEAT = { change: 0.35, someoneNew: 0.45 } as const;
/** How far the pointer goes before a press is a drag, and how far beside a mark it still finds it. */
const DRAG = 4;
const BESIDE = 5;
const FADE = 120;
const EASE = 180;
const EASE_WHILE_SETTLING = 420;
/** What is free around the web when it is all shown. The cards are on the right. */
const MARGIN = { left: 44, top: 30, bottom: 22, right: 308 } as const;
/** Narrower than this, the cards are over the picture. */
const NARROW = 720;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

const NOTHING_LIT: Light = { chosen: undefined, found: undefined, pointed: undefined };
const NOTHING: Web = { keys: [], links: [], order: [] };

export class Scene {
  private gl: Renderer;
  private readonly context: CanvasRenderingContext2D;
  private readonly marksCanvas: HTMLCanvasElement;
  private readonly wordsCanvas: HTMLCanvasElement;
  private readonly sim: SimLink;
  private readonly paint: Paint;
  private readonly off: (() => void)[] = [];

  private web: Web = NOTHING;
  private marks: readonly SceneMark[] = [];
  private at = new Map<string, number>();
  private around: number[][] = [];
  /** Where each was that is not drawn now. */
  private readonly before: Map<string, readonly [number, number]>;
  private kept: Kept | undefined;

  private gen = 0;
  private places = new Float32Array(placesFor(0));
  private spare: Float32Array | undefined;
  private isMoved = false;
  private isAsked = false;
  private isLive = false;
  private isHeld = false;
  private heat = 0;

  private light: Light = NOTHING_LIT;
  private hover = -1;
  private lit: readonly number[] = [];
  /** How far each steps back, now and in the end. The marks come first, then the links. */
  private back = new Float32Array(0);
  private backTo = new Float32Array(0);
  /** The second byte of each state: a ring, or the ink of a link. */
  private stands = new Uint8Array(0);
  private isLit = false;

  private readonly camera: Camera = { z: 1, x: 0, y: 0 };
  private readonly target: Camera = { z: 1, x: 0, y: 0 };
  /** Nobody has moved the camera since it showed everything. */
  private isFitted = true;
  /** What the camera stays on until the web is at rest. */
  private follows: string | undefined;

  private request = 0;
  private lastFrame = 0;
  private w = 1;
  private h = 1;
  private dpr = 1;
  private press:
    | { id: number; px: number; py: number; cx: number; cy: number; mark: number; moved: boolean }
    | undefined;
  private isEnded = false;

  constructor(
    private readonly stage: HTMLElement,
    private readonly tokens: Tokens,
    private readonly moves: boolean,
    private readonly hooks: SceneHooks,
    kept: Kept | undefined,
  ) {
    const { colour } = tokens;
    this.paint = { paper: colour("paper"), ink: colour("ink"), link: colour("link") };
    // Made here and taken away in `end`: a canvas that gave its context back never gets another.
    this.marksCanvas = document.createElement("canvas");
    this.wordsCanvas = document.createElement("canvas");
    for (const canvas of [this.marksCanvas, this.wordsCanvas]) canvas.ariaHidden = "true";
    this.gl = new Renderer(this.marksCanvas);
    const context = this.wordsCanvas.getContext("2d");
    if (!context) throw new NoWebGL();
    this.context = context;
    stage.append(this.marksCanvas, this.wordsCanvas);

    this.kept = kept;
    this.before = new Map(kept?.places);
    if (kept) {
      Object.assign(this.camera, kept.camera);
      Object.assign(this.target, kept.camera);
      this.isFitted = kept.isFitted;
    }
    this.sim = startSim((msg) => this.heard(msg));
    this.listen();
    this.resize();
  }

  /* What is shown */

  /**
   * Another web. A mark that was drawn before keeps its place, and a new one starts beside those it is
   * linked to. `isAsked` says that he asked for it, and then all of it is shown when all of it was.
   */
  show(web: Web, marks: readonly SceneMark[], isAsked: boolean) {
    const old = this.kept?.web ?? this.web;
    const isFirst = old.keys.length === 0;
    if (!isFirst && isSame(old, web) && this.web !== NOTHING) {
      this.web = web;
      this.dress(marks);
      return;
    }
    this.remember();
    const n = web.keys.length;
    const places = new Float32Array(placesFor(n));
    const around: number[][] = web.keys.map(() => []);
    for (const { one, other } of web.links) {
      around[one]?.push(other);
      around[other]?.push(one);
    }
    const isKnown = web.keys.map((key, i) => {
      const place = this.before.get(key);
      if (place) places.set(place, 2 * i);
      return place !== undefined;
    });
    const isNew = isKnown.includes(false);
    // The most linked first, in the middle. Each next one starts beside those it is linked to, so two
    // webs that no link joins do not start through each other.
    web.order.forEach((i, rank) => {
      if (isKnown[i]) return;
      const known = around[i]!.filter((other) => isKnown[other]);
      const angle = rank * GOLDEN;
      const from = [0, 0];
      let r = 34 * Math.sqrt(rank + 0.5);
      if (known.length > 0) {
        for (const other of known) {
          from[0]! += places[2 * other]! / known.length;
          from[1]! += places[2 * other + 1]! / known.length;
        }
        r = 2 * RADIUS + ROOM;
      }
      places[2 * i] = from[0]! + r * Math.cos(angle);
      places[2 * i + 1] = from[1]! + r * Math.sin(angle);
      isKnown[i] = true;
    });

    const isBack = this.kept !== undefined && isSame(old, web);
    if (isBack) this.heat = this.kept?.heat ?? 0;
    else if (isFirst) this.heat = 1;
    else this.heat = isNew ? HEAT.someoneNew : HEAT.change;
    if (!isAsked && !isFirst && !isBack) this.isFitted = false;
    this.kept = undefined;

    this.web = web;
    this.at = new Map(web.keys.map((key, i) => [key, i]));
    this.around = around;
    this.places = places;
    this.spare = new Float32Array(places.length);
    this.isAsked = false;
    this.isLive = this.heat > 0 && n > 0;
    this.isHeld = false;
    this.hover = -1;
    this.press = undefined;
    this.back = new Float32Array(n + web.links.length);
    this.backTo = new Float32Array(this.back.length);
    this.stands = new Uint8Array(this.back.length);
    this.upload();
    this.dress(marks);
    this.relight(false);

    this.gen++;
    const { src, dst } = ends(web);
    this.sim.post({
      t: "init",
      gen: this.gen,
      unseen: !this.moves,
      n,
      src,
      dst,
      length: Float32Array.from(web.links, ({ weight }) => lengthOf(weight)),
      room: new Float32Array(n).fill(RADIUS + ROOM),
      pos: places.slice(0, 2 * n),
      alpha: this.heat,
    });
    if (this.isFitted && (isFirst || !this.isLive)) this.fit(false);
    this.invalidate();
  }

  /** The same marks with another look. */
  private dress(marks: readonly SceneMark[]) {
    this.marks = marks;
    this.gl.looks(marks);
    this.invalidate();
  }

  private upload() {
    const { web } = this;
    const { src, dst } = ends(web);
    this.gl.web(web.keys.length, src, dst, (link) => web.links[link]?.weight === "faint");
    this.isMoved = true;
  }

  private remember() {
    this.web.keys.forEach((key, i) => {
      this.before.set(key, [this.places[2 * i]!, this.places[2 * i + 1]!]);
    });
  }

  /* What stands out */

  setLight(light: Light) {
    // What stood out when he left stands out at once when he is back.
    const isFirst = this.light === NOTHING_LIT;
    this.light = light;
    this.relight(!isFirst);
  }

  private relight(fades: boolean) {
    const { web, light, around } = this;
    const n = web.keys.length;
    const chosen = this.chosen;
    const focus = this.hover >= 0 ? this.hover : chosen;
    const found = light.found?.flatMap((key) => this.at.get(key) ?? []);
    if (found && this.hover < 0) this.lit = found;
    else if (focus >= 0) this.lit = [focus, ...around[focus]!];
    else this.lit = [];
    this.isLit = found !== undefined || focus >= 0;

    this.backTo.fill(this.isLit ? 1 : 0);
    for (const i of this.lit) this.backTo[i] = 0;
    if (chosen >= 0) this.backTo[chosen] = 0;
    this.stands.fill(0);
    if (chosen >= 0) this.stands[chosen] = 255;
    const pointed = light.pointed === undefined ? -1 : (this.at.get(light.pointed) ?? -1);
    web.links.forEach(({ one, other }, link) => {
      if (this.lit[0] !== focus || focus < 0 || (one !== focus && other !== focus)) return;
      this.backTo[n + link] = 0;
      if (focus !== chosen) return;
      this.stands[n + link] = one === pointed || other === pointed ? 255 : 128;
    });
    if (!fades || !this.moves) this.back.set(this.backTo);
    this.sendStates();
    this.invalidate();
  }

  private get chosen(): number {
    const { chosen } = this.light;
    return chosen === undefined ? -1 : (this.at.get(chosen) ?? -1);
  }

  private sendStates() {
    const n = this.web.keys.length;
    const states = new Uint8Array(2 * this.back.length);
    this.back.forEach((back, i) => {
      states[2 * i] = Math.round(255 * back);
      states[2 * i + 1] = this.stands[i]!;
    });
    this.gl.states(states.subarray(0, 2 * n), states.subarray(2 * n));
  }

  /** Says whether something is still on its way. */
  private fade(ms: number): boolean {
    let isMoving = false;
    let isChanged = false;
    for (let i = 0; i < this.back.length; i++) {
      const left = this.backTo[i]! - this.back[i]!;
      if (left === 0) continue;
      isChanged = true;
      const step = ms / FADE;
      if (Math.abs(left) <= step) this.back[i] = this.backTo[i]!;
      else {
        this.back[i]! += Math.sign(left) * step;
        isMoving = true;
      }
    }
    if (isChanged) this.sendStates();
    return isMoving;
  }

  /* The simulation */

  private heard(msg: HostOut) {
    if (this.isEnded) return;
    if (msg.t === "rest") {
      // One that stopped since the window is hidden goes on when it is back.
      if (msg.gen !== this.gen || document.hidden) return;
      this.isLive = false;
      this.isHeld = false;
      // Nothing was asked while it settled unseen: now where everything came to rest.
      if (!this.isAsked) this.ask();
      this.invalidate();
      return;
    }
    this.isAsked = false;
    if (msg.gen !== this.gen || !msg.filled) {
      if (msg.gen === this.gen) this.invalidate();
      return;
    }
    this.spare = this.places;
    this.places = new Float32Array(msg.buf);
    this.isMoved = true;
    this.heat = msg.alpha;
    this.isLive = msg.live;
    this.isHeld = msg.held;
    if (!this.isLive) {
      if (this.follows) this.centre(this.follows);
      else if (this.isFitted) this.fit(true);
      this.follows = undefined;
    }
    this.invalidate();
  }

  private ask() {
    if (!this.spare) return;
    const buf = this.spare.buffer as ArrayBuffer;
    this.spare = undefined;
    this.isAsked = true;
    this.sim.post({ t: "frame", gen: this.gen, buf }, [buf]);
  }

  /** It is laid out without being shown. */
  private get isUnseen(): boolean {
    return !this.moves && (this.isLive || this.isAsked) && !this.isHeld;
  }

  /* The camera */

  private get room() {
    const right = this.w > NARROW ? MARGIN.right : MARGIN.left;
    return { x0: MARGIN.left, y0: MARGIN.top, x1: this.w - right, y1: this.h - MARGIN.bottom };
  }

  private go(to: Camera, eased = true) {
    Object.assign(this.target, to);
    if (!eased || !this.moves) Object.assign(this.camera, to);
    this.invalidate();
  }

  /** All of it, in the room beside the cards. */
  fit(eased = true) {
    this.isFitted = true;
    this.follows = undefined;
    const bounds = boundsOf(this.places, this.web.keys.length);
    // The names stand under the marks.
    const around = RADIUS + 4;
    this.go(
      fitTo(
        {
          x0: bounds.x0 - around,
          y0: bounds.y0 - around,
          x1: bounds.x1 + around,
          y1: bounds.y1 + around + 16,
        },
        this.room,
      ),
      eased,
    );
  }

  zoomBy(by: number, px?: number, py?: number) {
    const { x0, x1, y0, y1 } = this.room;
    this.isFitted = false;
    this.follows = undefined;
    this.go(zoomAbout(this.target, px ?? (x0 + x1) / 2, py ?? (y0 + y1) / 2, by));
  }

  /** Brings one to the middle, near enough for its name. */
  centre(key: string) {
    const i = this.at.get(key);
    if (i === undefined) return;
    const { x0, x1, y0, y1 } = this.room;
    const [wx, wy] = [this.places[2 * i]!, this.places[2 * i + 1]!];
    const z = Math.max(1, this.target.z);
    this.isFitted = false;
    this.follows = this.isLive ? key : undefined;
    this.go(centreOn(wx, wy, (x0 + x1) / 2, (y0 + y1) / 2, z));
  }

  /** Moves no more than it takes to see one beside the cards. */
  bringIn(key: string) {
    const i = this.at.get(key);
    if (i === undefined) return;
    const { x0, x1, y0, y1 } = this.room;
    const { x, y, z } = this.target;
    const [px, py] = [this.places[2 * i]! * z + x, this.places[2 * i + 1]! * z + y];
    const within = (at: number, from: number, to: number) => Math.min(Math.max(at, from), to) - at;
    const [dx, dy] = [within(px, x0, x1), within(py, y0, y1 - 16)];
    if (dx === 0 && dy === 0) return;
    this.isFitted = false;
    this.go({ z, x: x + dx, y: y + dy });
  }

  /** The nearest mark that way from one, or the most linked of all from none. */
  nearest(from: string | undefined, way: Way): string | undefined {
    const { keys, order } = this.web;
    const start = from === undefined ? undefined : this.at.get(from);
    if (start === undefined) return order[0] === undefined ? undefined : keys[order[0]];
    const [ux, uy] = WAYS[way];
    let best: string | undefined;
    let least = Number.POSITIVE_INFINITY;
    keys.forEach((key, i) => {
      const dx = this.places[2 * i]! - this.places[2 * start]!;
      const dy = this.places[2 * i + 1]! - this.places[2 * start + 1]!;
      const along = dx * ux + dy * uy;
      const aside = Math.abs(dx * uy - dy * ux);
      // What is more to the side than that way belongs to another arrow.
      if (along <= 0 || aside > along) return;
      const far = along + 2 * aside;
      if (far < least) [best, least] = [key, far];
    });
    return best;
  }

  /* The frame */

  private invalidate() {
    if (this.isEnded || this.request) return;
    this.request = requestAnimationFrame((time) => this.frame(time));
    this.stage.dataset.picture = "moving";
  }

  private frame(time: number) {
    this.request = 0;
    if (this.isEnded || this.gl.isLost) return;
    const ms = Math.min(50, time - (this.lastFrame || time));
    this.lastFrame = time;
    if (this.isUnseen) return;
    if (this.isLive && !this.isAsked) this.ask();
    if (this.isLive && this.moves && !this.isHeld) {
      if (this.follows) this.centre(this.follows);
      else if (this.isFitted) this.fit();
    }
    const isSettling = this.isLive && this.isFitted;
    const part = this.moves ? 1 - 0.001 ** (ms / (isSettling ? EASE_WHILE_SETTLING : EASE)) : 1;
    const isOnItsWay = ease(this.camera, this.target, part);
    const isFading = this.fade(ms);
    if (this.isMoved) {
      this.gl.move(this.places);
      this.isMoved = false;
    }
    const { w, h, dpr, places } = this;
    const { x, y, z } = this.camera;
    const frame = { w, h, dpr, x, y, z, scale: markZoom(z) };
    this.gl.draw(frame, this.paint);
    const { text } = this.tokens;
    drawLabels({
      ...frame,
      context: this.context,
      places,
      radius: RADIUS,
      words: this.marks,
      order: this.web.order,
      lit: this.lit,
      chosen: this.chosen,
      back: this.back,
      font: text("sans"),
      paper: text("paper"),
      ink: text("ink"),
      slate: text("slate"),
    });
    // The answer of the worker asks for the next one.
    if (isOnItsWay || isFading) this.invalidate();
    else if (!this.isLive && !this.isAsked) {
      this.lastFrame = 0;
      this.stage.dataset.picture = "rest";
    }
  }

  /* The pointer */

  private pick(px: number, py: number): number {
    const { x, y, z } = this.camera;
    const reach = Math.max(RADIUS * markZoom(z), SIZES.least) + BESIDE;
    let best = -1;
    let least = reach * reach;
    for (let i = 0; i < this.web.keys.length; i++) {
      const dx = this.places[2 * i]! * z + x - px;
      const dy = this.places[2 * i + 1]! * z + y - py;
      const far = dx * dx + dy * dy;
      if (far < least) [best, least] = [i, far];
    }
    return best;
  }

  private setHover(i: number) {
    if (i === this.hover) return;
    this.hover = i;
    this.stage.dataset.over = i >= 0 ? "mark" : "";
    this.relight(true);
  }

  private listen() {
    const { stage } = this;
    const on = <Name extends keyof HTMLElementEventMap>(
      name: Name,
      answer: (event: HTMLElementEventMap[Name]) => void,
      target: HTMLElement = stage,
    ) => {
      target.addEventListener(name, answer, { passive: false });
      this.off.push(() => target.removeEventListener(name, answer));
    };
    const pointOf = (event: MouseEvent) => {
      const { left, top } = stage.getBoundingClientRect();
      return { px: event.clientX - left, py: event.clientY - top };
    };
    on("pointermove", (event) => {
      const { px, py } = pointOf(event);
      const { press } = this;
      if (!press || press.id !== event.pointerId) {
        if (event.pointerType !== "touch") this.setHover(this.pick(px, py));
        return;
      }
      if (Math.hypot(px - press.px, py - press.py) > DRAG) press.moved = true;
      if (!press.moved) return;
      this.isFitted = false;
      this.follows = undefined;
      const { x, y, z } = this.camera;
      if (press.mark >= 0) {
        this.sim.post({ t: "pin", i: press.mark, x: (px - x) / z, y: (py - y) / z });
        this.isLive = true;
        this.isHeld = true;
        this.invalidate();
      } else this.go({ z, x: press.cx + px - press.px, y: press.cy + py - press.py }, false);
    });
    on("pointerdown", (event) => {
      if (event.button !== 0 || this.press) return;
      const { px, py } = pointOf(event);
      const { x, y } = this.camera;
      const mark = this.pick(px, py);
      this.press = { id: event.pointerId, px, py, cx: x, cy: y, mark, moved: false };
      stage.setPointerCapture(event.pointerId);
      if (mark < 0) stage.dataset.over = "held";
    });
    const letGo = (event: PointerEvent, isClick: boolean) => {
      const { press } = this;
      if (!press || press.id !== event.pointerId) return;
      this.press = undefined;
      if (press.mark < 0) stage.dataset.over = "";
      if (press.moved && press.mark >= 0) {
        this.sim.post({ t: "drop" });
        this.invalidate();
      } else if (!press.moved && isClick) this.hooks.choose(this.web.keys[press.mark]);
    };
    on("pointerup", (event) => letGo(event, true));
    on("pointercancel", (event) => letGo(event, false));
    on("pointerleave", () => {
      if (!this.press) this.setHover(-1);
    });
    on("dblclick", (event) => {
      const { px, py } = pointOf(event);
      const key = this.web.keys[this.pick(px, py)];
      if (key) this.hooks.open(key);
    });
    on("wheel", (event) => {
      event.preventDefault();
      const { px, py } = pointOf(event);
      // Two fingers on a pad come as a wheel with Ctrl held, in small steps.
      const by = event.ctrlKey ? 0.012 : event.deltaMode === 1 ? 0.05 : 0.0016;
      this.zoomBy(Math.exp(-event.deltaY * by), px, py);
    });

    const { marksCanvas } = this;
    const onLost = (event: Event) => event.preventDefault();
    const onBack = () => {
      if (this.isEnded) return;
      this.gl = new Renderer(marksCanvas);
      this.upload();
      this.dress(this.marks);
      this.sendStates();
    };
    marksCanvas.addEventListener("webglcontextlost", onLost);
    marksCanvas.addEventListener("webglcontextrestored", onBack);
    const onVisible = () => {
      this.sim.post({ t: document.hidden ? "pause" : "resume" });
      if (!document.hidden) this.invalidate();
    };
    document.addEventListener("visibilitychange", onVisible);
    this.off.push(() => document.removeEventListener("visibilitychange", onVisible));
    const size = new ResizeObserver(() => this.resize());
    size.observe(stage);
    this.off.push(() => size.disconnect());
  }

  private resize() {
    const { width, height } = this.stage.getBoundingClientRect();
    this.w = Math.max(1, Math.round(width));
    this.h = Math.max(1, Math.round(height));
    this.dpr = window.devicePixelRatio || 1;
    for (const canvas of [this.marksCanvas, this.wordsCanvas]) {
      canvas.width = Math.round(this.w * this.dpr);
      canvas.height = Math.round(this.h * this.dpr);
    }
    if (this.isFitted) this.fit(false);
    else this.invalidate();
  }

  /** What the next one starts from. */
  end(): Kept {
    this.remember();
    const kept: Kept = {
      places: this.before,
      web: this.web === NOTHING ? this.kept?.web : this.web,
      camera: { ...this.target },
      isFitted: this.isFitted,
      heat: this.isLive ? Math.max(this.heat, 0.05) : 0,
    };
    this.isEnded = true;
    cancelAnimationFrame(this.request);
    for (const stop of this.off) stop();
    this.sim.end();
    this.gl.end();
    this.marksCanvas.remove();
    this.wordsCanvas.remove();
    return kept;
  }
}

const WAYS: Readonly<Record<Way, readonly [number, number]>> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

const ends = ({ links }: Web) => ({
  src: Int32Array.from(links, ({ one }) => one),
  dst: Int32Array.from(links, ({ other }) => other),
});

/** The same marks with the same links, whatever they look like. */
const isSame = (one: Web, other: Web): boolean =>
  one === other ||
  (one.keys.length === other.keys.length &&
    one.links.length === other.links.length &&
    one.keys.every((key, i) => key === other.keys[i]) &&
    one.links.every((link, i) => {
      const its = other.links[i];
      return link.one === its?.one && link.other === its.other && link.weight === its.weight;
    }));
