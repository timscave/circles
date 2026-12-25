import type { ReactNode } from "react";

/** The icons of the design, each in a square of 24. */
const DRAWINGS = {
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
      <circle cx="8.3" cy="14.3" r=".6" />
      <circle cx="12" cy="14.3" r=".6" />
      <circle cx="15.7" cy="14.3" r=".6" />
    </>
  ),
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  down: <path d="m6 9.5 6 6 6-6" />,
  minus: <path d="M5 12h14" />,
  network: (
    <>
      <circle cx="6.5" cy="7" r="3" />
      <circle cx="18.2" cy="9.3" r="2.3" />
      <circle cx="10.8" cy="18.2" r="2.3" />
      <path d="m9.4 7.6 6.5 1.3M7.6 9.8l2.3 6.3M16.7 11l-4.4 5.4" />
    </>
  ),
  "open-link": <path d="M7 17 17 7M9 7h8v8" />,
  organizations: (
    <>
      <rect x="5" y="3.5" width="14" height="17" rx="2" />
      <path d="M9 8h1.5M13.5 8H15M9 12h1.5M13.5 12H15M10 20.5v-4h4v4" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8.5" r="3.5" />
      <path d="M2.8 19.5c.6-3.4 3-5.2 6.2-5.2s5.6 1.8 6.2 5.2M16 5.2a3.5 3.5 0 0 1 0 6.6M18.4 14.9c1.6.8 2.6 2.3 2.9 4.6" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  promises: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.4 12.3 2.4 2.4 4.8-5.2" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.6-3.6" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7.5h9M18.5 7.5H20M4 16.5h1.5M11 16.5h9" />
      <circle cx="15.7" cy="7.5" r="2.4" />
      <circle cx="8.3" cy="16.5" r="2.4" />
    </>
  ),
  threads: (
    <>
      <circle cx="6" cy="18.5" r="2.3" />
      <circle cx="18" cy="5.5" r="2.3" />
      <path d="M8.3 18.5H14a3.25 3.25 0 0 0 0-6.5h-4a3.25 3.25 0 0 1 0-6.5h5.7" />
    </>
  ),
  today: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M8 3v4M16 3v4M3.5 10.5h17" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof DRAWINGS;
export const ICONS = Object.keys(DRAWINGS) as IconName[];

interface IconProps {
  readonly name: IconName;
  readonly size?: number;
  readonly stroke?: number;
}

/** An icon is always beside a word or in a button that has a name, so it is hidden from a reader. */
export function Icon({ name, size = 17, stroke = 1.8 }: IconProps) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {DRAWINGS[name]}
    </svg>
  );
}
