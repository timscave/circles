/** The mark of the app: a round frame with a gap, a dot in it and a blue dot on the gap. */
export function Mark({ size = 26 }: { readonly size?: number }) {
  return (
    <svg className="icon" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <path
        d="M36.6 9.5A23 23 0 1 0 53.9 26.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <circle cx="31" cy="33" r="7" fill="currentColor" />
      <circle cx="49.5" cy="14.5" r="6.5" fill="var(--blue)" />
    </svg>
  );
}
