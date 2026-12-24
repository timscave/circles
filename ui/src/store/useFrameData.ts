import { useMemo, useSyncExternalStore } from "react";
import type { FrameData } from "../frame/FrameData";
import type { Opening } from "./Opening";
import type { Store } from "./Store";

const NEVER = () => () => {};
const NONE: readonly never[] = [];

/** What the store answers, once there is one. */
const useFrom = <T>(store: Store | undefined, get: (store: Store) => T): T | undefined =>
  useSyncExternalStore(store?.subscribe ?? NEVER, () => store && get(store));

/** What the frame shows, from the address book. It is drawn before that is there. */
export function useFrameData(opening: Opening): FrameData {
  const { store, failure } = useSyncExternalStore(opening.subscribe, opening.opened);
  const counts = useFrom(store, (from) => from.read("get_today", { limit: 0 }).data?.counts);
  const today = counts?.beside_today ?? 0;
  const circles = useFrom(store, (from) => from.read("list_circles", {}).data?.circles) ?? NONE;
  const notice = useFrom(store, (from) => from.notice());

  return useMemo(
    () => ({
      isOpen: store !== undefined,
      failure: failure && { ...failure, onAgain: opening.again },
      counts: { today },
      circles,
      notice,
      onDismissNotice: () => store?.dismissNotice(),
    }),
    [store, failure, opening, today, circles, notice],
  );
}
