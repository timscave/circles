import "./OrganizationMark.css";

interface OrganizationMarkProps {
  readonly initials: string;
  /** 28 in a suggestion, 34 in a list, 50 in a thread, 62 on its card. */
  readonly size?: 28 | 34 | 50 | 62;
}

/** An organization's initials in a rounded square, so that it is never taken for a person. */
export function OrganizationMark({ initials, size = 34 }: OrganizationMarkProps) {
  return (
    <span className={`organization-mark organization-mark-${size}`} aria-hidden="true">
      {initials}
    </span>
  );
}
