interface SaidLineProps {
  /** "22 Dec". */
  readonly day: string;
  /** Who said it, where the line is not theirs. */
  readonly who?: string;
  readonly text: string;
}

/** The last thing said, in two lines at most. */
export function SaidLine({ day, who, text }: SaidLineProps) {
  return (
    <p className="said-line">
      <span className="said-day mono">{day}</span> {who !== undefined && `${who}: `}
      {text || <span className="unsaid">Nothing written down.</span>}
    </p>
  );
}
