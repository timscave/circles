import { useId } from "react";
import { Checkbox } from "../../parts/Checkbox";
import { counted, type Net } from "./net";

interface ShowProps {
  readonly net: Net;
  readonly hidden: ReadonlySet<string>;
  readonly organizations: boolean;
  readonly alone: boolean;
  readonly onHide: (hidden: readonly string[]) => void;
  readonly onOrganizations: (shown: boolean) => void;
  readonly onAlone: (shown: boolean) => void;
}

/** Who is in the picture. The boxes of the circles have their colours, so they are the legend too. */
export function Show(props: ShowProps) {
  const { net, hidden, organizations, alone, onHide, onOrganizations, onAlone } = props;
  const title = useId();
  return (
    <section className="network-card network-show" aria-labelledby={title}>
      <h2 id={title}>Show</h2>
      {net.rows.map(({ id, name, colour, count }) => (
        <label key={id} className="network-row" data-colour={colour}>
          <input
            type="checkbox"
            className="box network-box"
            aria-label={`${name}, ${counted(count, "person", "people")}`}
            checked={!hidden.has(id)}
            onChange={({ target }) =>
              onHide(target.checked ? [...hidden].filter((one) => one !== id) : [...hidden, id])
            }
          />
          <span className="network-name">{name}</span>
          <span className="mono">{count}</span>
        </label>
      ))}
      <div className="network-more">
        <Checkbox
          label="Organizations"
          detail={`${net.organizations}`}
          checked={organizations}
          onChange={onOrganizations}
        />
        <Checkbox
          label="People with no link"
          detail={`${net.alone}`}
          checked={alone}
          onChange={onAlone}
        />
      </div>
    </section>
  );
}
