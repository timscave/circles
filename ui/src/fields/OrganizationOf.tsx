import { OrganizationMark } from "../parts/OrganizationMark";
import { SuggestField } from "../parts/SuggestField";
import { useRead } from "../store";

/** What is in the field: a text, and which organization it is once one was picked. */
export interface ChosenOrganization {
  readonly text: string;
  readonly id?: number;
  /** He said that it is another one than those with a name like it. */
  readonly isNew?: boolean;
}

export const NO_ORGANIZATION: ChosenOrganization = { text: "" };

/** The part of a write that names it. */
export const organizationInput = ({ text, id, isNew }: ChosenOrganization) => {
  const organization = id ?? (text.trim() || null);
  return isNew ? { organization, new_organization: true } : { organization };
};

interface OrganizationOfProps {
  readonly label?: string;
  readonly optional?: boolean;
  readonly value: ChosenOrganization;
  readonly onChange: (value: ChosenOrganization) => void;
  readonly error?: string;
}

/** An organization, suggested among the ones he has. Another name makes a new one. */
export function OrganizationOf(props: OrganizationOfProps) {
  const { label = "Organization", value, onChange, ...rest } = props;
  const { data } = useRead("find_names", { kind: "organizations", text: value.text });
  const found = value.text.trim() === "" ? [] : (data?.found ?? []);
  return (
    <SuggestField
      {...rest}
      label={label}
      value={value.text}
      onChange={(text) => onChange({ text })}
      options={found.map(({ id, name, initials, line }) => ({
        id,
        name,
        detail: line,
        mark: <OrganizationMark initials={initials} size={28} />,
      }))}
      onPick={({ id, name }) => onChange({ text: name, id: Number(id) })}
      onNew={data?.same ? undefined : (text) => onChange({ text, isNew: true })}
    />
  );
}
