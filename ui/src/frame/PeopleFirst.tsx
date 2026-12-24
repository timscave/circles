import type { ReactNode } from "react";
import { LinkButton } from "../parts/Button";
import { useRead } from "../store";
import { useOver } from "./useOver";

interface PeopleFirstProps {
  /** The button that adds what the screen is for. */
  readonly children: ReactNode;
}

/** The button of an empty screen whose form asks with whom: somebody has to be there first. */
export function PeopleFirst({ children }: PeopleFirstProps) {
  const { linkTo } = useOver();
  const everyone = useRead("list_people", { limit: 0 }).data?.everyone;
  if (everyone !== 0) return children;
  return (
    <LinkButton look="main" icon="plus" {...linkTo("person")}>
      Add a person
    </LinkButton>
  );
}
