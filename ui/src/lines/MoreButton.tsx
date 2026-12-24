import "./lines.css";

interface MoreButtonProps {
  readonly onMore: () => void;
  /** What comes: "Show 7 older". */
  readonly children: string;
}

/** Under the lines of a long list, for the ones that were not asked for yet. */
export function MoreButton({ onMore, children }: MoreButtonProps) {
  return (
    <button type="button" className="more-lines" onClick={onMore}>
      {children}
    </button>
  );
}
