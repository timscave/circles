import { useState } from "react";
import { CirclesField } from "../parts/TokensField";
import { type CircleRef, useRead } from "../store";
import { plain } from "./plain";

interface CirclesOfProps {
  /** The first gives the colour of the initials. */
  readonly circles: readonly CircleRef[];
  readonly onChange: (circles: readonly CircleRef[]) => void;
}

/** The circles someone is in, among those there are: new ones are made in Settings. */
export function CirclesOf({ circles, onChange }: CirclesOfProps) {
  const [typed, setTyped] = useState("");
  const all = useRead("list_circles", {}).data?.circles ?? [];
  const wanted = plain(typed.trim());
  const isThere = (id: CircleRef["id"]) => circles.some((one) => one.id === id);
  const found = all.filter(({ id, name }) => !isThere(id) && plain(name).includes(wanted));
  return (
    <CirclesField
      label="Circles"
      tokens={circles}
      onRemove={(id) => onChange(circles.filter((one) => one.id !== id))}
      typed={typed}
      onType={setTyped}
      options={found}
      onAdd={(id) => onChange([...circles, ...found.filter((one) => one.id === id)])}
    />
  );
}
