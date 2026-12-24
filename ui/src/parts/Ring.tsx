/** Where someone is in their rhythm. `circles-core` works it out: this only draws it. */
export interface RingState {
  /** `ahead` of the next contact, due `today`, or `late`. */
  readonly state: "ahead" | "today" | "late";
  /** From 0 to 1: how much of the rhythm is gone, or of the second lap when late. */
  readonly share: number;
}

/** The sizes of a ring, with the width of its line. */
export const RINGS = { 34: 3, 36: 3, 50: 3.5, 76: 5 } as const;
export type RingSize = keyof typeof RINGS;

const TRACKS = { ahead: "var(--ring-track)", today: "var(--blue)", late: "var(--ring-late)" };

interface RingProps {
  readonly ring: RingState;
  readonly size: RingSize;
}

/** It says nothing a screen reader needs: how late someone is always stands in words beside it. */
export function Ring({ ring: { state, share }, size }: RingProps) {
  const middle = size / 2;
  const width = RINGS[size];
  const circle = {
    cx: middle,
    cy: middle,
    r: middle - width / 2,
    fill: "none",
    strokeWidth: width,
  };
  const around = 2 * Math.PI * circle.r;
  const gone = around * Math.min(1, Math.max(0, share));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle {...circle} stroke={TRACKS[state]} />
      {state !== "today" && gone > 0 && (
        <circle
          {...circle}
          stroke={state === "late" ? "var(--late)" : "var(--ink)"}
          strokeDasharray={`${gone.toFixed(2)} ${around.toFixed(2)}`}
          transform={`rotate(-90 ${middle} ${middle})`}
        />
      )}
    </svg>
  );
}
