import { Button } from "../../parts/Button";
import { EXPORT, useFile } from "../../store";

/** The copies of the address book, and everything in one file. */
export function YourData() {
  const { status, problem, isCopying, backUp } = useFile();
  const trouble = problem ?? status?.backups.trouble ?? undefined;
  return (
    <ul className="settings-lines">
      <li>
        <b>Backup</b>
        <Button small disabled={isCopying} onClick={backUp}>
          Back up now
        </Button>
        <p role="status">{status?.backups.text}</p>
        {trouble !== undefined && (
          <p className="field-error" role="alert">
            {trouble}
          </p>
        )}
      </li>
      <li>
        <b>Export</b>
        <a className="button button-outline small" href={EXPORT} download>
          Export
        </a>
        <p>Everything in one file you can open elsewhere.</p>
      </li>
    </ul>
  );
}
