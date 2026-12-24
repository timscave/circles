import { createContext, useContext } from "react";
import type { CircleColour } from "../parts/colours";

export interface FrameCircle {
  readonly id: string | number;
  readonly name: string;
  readonly colour: CircleColour;
  /** Its rhythm in days. Nothing for a circle without one. */
  readonly every: number | null;
}

/** What the sidebar shows of the address book. The store gives it. */
export interface FrameData {
  readonly counts: {
    /** Who is to be met or contacted today. */
    readonly today: number;
  };
  /** In the order of the settings. */
  readonly circles: readonly FrameCircle[];
}

/** A frame around an empty address book. */
export const EMPTY_FRAME: FrameData = { counts: { today: 0 }, circles: [] };

export const FrameContext = createContext<FrameData>(EMPTY_FRAME);
export const useFrame = (): FrameData => useContext(FrameContext);
