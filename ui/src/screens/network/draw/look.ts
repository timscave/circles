/** The tokens of `tokens.css` as numbers, for the picture, and how each mark is drawn with them. */
import type { CircleColour } from "../../../parts/colours";
import type { Colour, MarkLook } from "./gl";
import type { Words } from "./labels";

/** Every mark has this size. */
export const RADIUS = 13;

export interface Tokens {
  /** The value in the file. */
  readonly text: (name: string) => string;
  readonly colour: (name: string) => Colour;
}

export function tokensOf(page: Element): Tokens {
  const style = getComputedStyle(page);
  const text = (name: string) => style.getPropertyValue(`--${name}`).trim();
  const colours = new Map<string, Colour>();
  const colour = (name: string) => {
    const known = colours.get(name);
    if (known) return known;
    const value = Number.parseInt(text(name).slice(1), 16);
    const parts: Colour = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
    colours.set(name, parts);
    return parts;
  };
  return { text, colour };
}

export interface MarkInWords {
  readonly name: string;
  readonly initials: string;
  readonly isOrganization: boolean;
  /** Of the first of their circles. Nothing for someone in none. */
  readonly colour: CircleColour | undefined;
  /** While the forces are shown: a number in the place of the initials, and how dark it is, to 100. */
  readonly force: { readonly figure: number; readonly strength: number } | undefined;
}

export type SceneMark = MarkLook & Words;

/** How strong the ink of a force is, at the least: a mark with none is still one. */
const LEAST = 0.08;

export function markOf(mark: MarkInWords, { text, colour }: Tokens): SceneMark {
  const { name, initials, isOrganization: isSquare } = mark;
  const base = { name, radius: RADIUS, isSquare };
  if (mark.force !== undefined) {
    const strength = LEAST + ((1 - LEAST) * mark.force.strength) / 100;
    const [paper, ink] = [colour("paper"), colour("ink")];
    const part = (at: 0 | 1 | 2) => Math.round(paper[at] + (ink[at] - paper[at]) * strength);
    // The letters are in whichever of the two is told better on it.
    const isPaper = strength > 0.5;
    return {
      ...base,
      inside: `${mark.force.figure}`,
      insideColour: text(isPaper ? "paper" : "ink"),
      isPaper,
      fill: [part(0), part(1), part(2)],
      line: colour("slate"),
    };
  }
  if (isSquare || !mark.colour) {
    return {
      ...base,
      inside: initials,
      insideColour: text(isSquare ? "ink" : "slate"),
      isPaper: false,
      fill: colour(isSquare ? "org-mark" : "paper"),
      line: colour("slate"),
    };
  }
  return {
    ...base,
    inside: initials,
    insideColour: text("paper"),
    isPaper: true,
    fill: colour(`circle-${mark.colour}`),
    line: undefined,
  };
}
