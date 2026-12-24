import { Select } from "../parts/Select";
import type { Channel } from "../store";

const CHANNELS: readonly { readonly id: Channel | ""; readonly name: string }[] = [
  { id: "", name: "Not known" },
  { id: "email", name: "Email" },
  { id: "phone", name: "Phone" },
  { id: "whatsapp", name: "WhatsApp" },
  { id: "linkedin", name: "LinkedIn" },
  { id: "telegram", name: "Telegram" },
  { id: "signal", name: "Signal" },
];

interface ChannelFieldProps {
  readonly value: Channel | null;
  readonly onChange: (value: Channel | null) => void;
}

/** The best way to reach someone. */
export function ChannelField({ value, onChange }: ChannelFieldProps) {
  return (
    <Select
      label="Best channel"
      value={value ?? ""}
      onChange={(channel) => onChange(channel || null)}
      options={CHANNELS}
    />
  );
}
