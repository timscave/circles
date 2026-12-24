import { FieldRow } from "../parts/Form";
import { TextField } from "../parts/TextField";
import type { Channel } from "../store";
import { ChannelField } from "./ChannelField";

export interface ContactText {
  readonly channel: Channel | null;
  readonly address: string;
  readonly city: string;
  readonly linkedin: string;
}

export const NO_CONTACT: ContactText = { channel: null, address: "", city: "", linkedin: "" };

/** The part of a write that says it. */
export const contactInput = ({ channel, address, city, linkedin }: ContactText) => ({
  channel,
  address: address.trim(),
  city: city.trim(),
  linkedin: linkedin.trim(),
});

interface ContactFieldsProps {
  readonly value: ContactText;
  readonly onChange: (value: ContactText) => void;
}

/** How to reach someone, and where they are. */
export function ContactFields({ value, onChange }: ContactFieldsProps) {
  const field = (name: "address" | "city" | "linkedin") => ({
    value: value[name],
    onChange: (text: string) => onChange({ ...value, [name]: text }),
  });
  return (
    <>
      <FieldRow>
        <ChannelField
          value={value.channel}
          onChange={(channel) => onChange({ ...value, channel })}
        />
        <TextField label="City" {...field("city")} />
      </FieldRow>
      <TextField label="Address" {...field("address")} />
      <TextField label="LinkedIn" {...field("linkedin")} />
    </>
  );
}
