/**
 * The words of the picture, on a canvas over the marks: what stands in a mark, and its name under it.
 *
 * The names of the lit ones come first, then the others by how much each is linked, and each only where
 * nothing stands. So there are more of them the nearer it is looked at.
 */
import { BACK, SIZES } from "./gl";

/** The most names in a frame, whatever the zoom. */
const MOST = 220;
/** The words come once a mark is this large on the screen, from its middle. */
const FROM = 8;
const NAME = { size: 11.5, gap: 4, halo: 3, height: 15 } as const;

export interface Words {
  readonly name: string;
  /** What stands in the mark. */
  readonly inside: string;
  readonly insideColour: string;
  /** Whether that is the paper, which does not step back with the mark. */
  readonly isPaper: boolean;
}

interface LabelScene {
  readonly context: CanvasRenderingContext2D;
  readonly w: number;
  readonly h: number;
  readonly dpr: number;
  readonly z: number;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly places: Float32Array;
  readonly radius: number;
  readonly words: readonly Words[];
  /** In the order in which they get a name. */
  readonly order: readonly number[];
  /** The ones whose names stand out, the most important first. */
  readonly lit: readonly number[];
  /** The one with the ring. */
  readonly chosen: number;
  /** How far each steps back, from 0 to 1. */
  readonly back: Float32Array;
  readonly font: string;
  readonly paper: string;
  readonly ink: string;
  readonly slate: string;
}

/** What is taken: boxes, found by the cells of a grid they lie in. */
class Taken {
  private readonly cells = new Map<number, number[]>();
  private readonly boxes: number[] = [];

  private each(x0: number, y0: number, x1: number, y1: number, at: (cell: number) => boolean) {
    for (let row = Math.floor(y0 / CELL); row <= Math.floor(y1 / CELL); row++)
      for (let column = Math.floor(x0 / CELL); column <= Math.floor(x1 / CELL); column++)
        if (at(row * 4096 + column)) return true;
    return false;
  }

  isFree(x0: number, y0: number, x1: number, y1: number): boolean {
    return !this.each(x0, y0, x1, y1, (cell) =>
      (this.cells.get(cell) ?? []).some((at) => {
        const { boxes } = this;
        return x0 < boxes[at + 2]! && x1 > boxes[at]! && y0 < boxes[at + 3]! && y1 > boxes[at + 1]!;
      }),
    );
  }

  take(x0: number, y0: number, x1: number, y1: number) {
    const at = this.boxes.push(x0, y0, x1, y1) - 4;
    this.each(x0, y0, x1, y1, (cell) => {
      const there = this.cells.get(cell);
      if (there) there.push(at);
      else this.cells.set(cell, [at]);
      return false;
    });
  }
}
const CELL = 64;

/** The width of each name, by its font. */
const widths = new Map<string, number>();

export function drawLabels(scene: LabelScene): void {
  const { context, w, h, dpr, z, x, y, places, words, back, chosen } = scene;
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, w, h);
  const onScreen = scene.radius * scene.scale;
  const radius = Math.max(onScreen, SIZES.least);
  const hasWords = onScreen >= FROM;
  const isNear = (px: number, py: number) => px > -90 && px < w + 90 && py > -40 && py < h + 40;
  context.textAlign = "center";
  context.lineJoin = "round";

  const taken = new Taken();
  if (hasWords) {
    context.textBaseline = "alphabetic";
    context.font = `600 ${Math.max(8, 0.8 * radius)}px ${scene.font}`;
    // Capitals and digits have no tails, so their middle is above that of the font.
    const down = Math.max(8, 0.8 * radius) * 0.35;
    for (let i = 0; i < words.length; i++) {
      const px = places[2 * i]! * z + x;
      const py = places[2 * i + 1]! * z + y;
      if (!isNear(px, py)) continue;
      const { inside, insideColour, isPaper } = words[i]!;
      context.globalAlpha = isPaper ? 1 : 1 - BACK * back[i]!;
      context.fillStyle = insideColour;
      context.fillText(inside, px, py + down);
      taken.take(px - radius, py - radius, px + radius, py + radius);
    }
  }

  context.textBaseline = "top";
  context.lineWidth = NAME.halo;
  context.strokeStyle = scene.paper;
  const lead = `600 ${NAME.size}px ${scene.font}`;
  const plain = `500 ${NAME.size}px ${scene.font}`;
  const named = new Set<number>();
  /** Says whether there was anywhere to put it. */
  const put = (i: number, isLit: boolean, isSure: boolean) => {
    const px = places[2 * i]! * z + x;
    const py = places[2 * i + 1]! * z + y;
    if (!isNear(px, py)) return false;
    const font = isLit ? lead : plain;
    const { name } = words[i]!;
    context.font = font;
    const key = `${font} ${name}`;
    let width = widths.get(key);
    if (width === undefined) {
      width = context.measureText(name).width;
      widths.set(key, width);
    }
    const ring = i === chosen ? SIZES.ringFrom + SIZES.ring : 0;
    const top = py + radius + ring + NAME.gap;
    const box = [px - width / 2, top, px + width / 2, top + NAME.height] as const;
    if (!isSure && !taken.isFree(...box)) return false;
    taken.take(...box);
    context.strokeText(name, px, top);
    context.globalAlpha = 1 - BACK * back[i]!;
    context.fillStyle = isLit ? scene.ink : scene.slate;
    context.fillText(name, px, top);
    context.globalAlpha = 1;
    return true;
  };

  let drawn = 0;
  for (const i of scene.lit) {
    if (drawn >= MOST) return;
    named.add(i);
    // The first one is what the others are about.
    if (put(i, true, i === scene.lit[0])) drawn++;
  }
  if (!hasWords) return;
  for (const i of scene.order) {
    if (drawn >= MOST) return;
    if (!named.has(i) && put(i, false, false)) drawn++;
  }
}
