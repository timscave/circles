import { createContext, useContext } from "react";
import type { CircleColour } from "../parts/colours";

export interface FrameCircle {
  readonly id: string | number;
  readonly name: string;
  readonly colour: CircleColour;
  /** Its rhythm in words: `30 days`, `no rhythm`. */
  readonly short: string;
}

export interface FrameNotice {
  /** Another number for another notice, which has its own time to be read. */
  readonly id: number;
  readonly message: string;
  readonly next: string | undefined;
  readonly refused: boolean;
}

/** Why there is no address book to show. */
export interface FrameFailure {
  readonly title: string;
  readonly text: string;
  readonly onAgain: () => void;
}

/** What the frame shows of the address book. The store gives it. */
export interface FrameData {
  /** Whether the address book is there, and with it what a screen needs. */
  readonly isOpen: boolean;
  readonly failure?: FrameFailure | undefined;
  readonly counts: {
    /** Who is to be met or contacted today. */
    readonly today: number;
  };
  /** In the order of the settings. */
  readonly circles: readonly FrameCircle[];
  readonly notice?: FrameNotice | undefined;
  readonly onDismissNotice: () => void;
}

/** The frame before the address book is there, or around an empty one. */
export const EMPTY_FRAME: FrameData = {
  isOpen: false,
  counts: { today: 0 },
  circles: [],
  onDismissNotice: () => {},
};

export const FrameContext = createContext<FrameData>(EMPTY_FRAME);
export const useFrame = (): FrameData => useContext(FrameContext);
