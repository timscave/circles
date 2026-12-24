import { type ComponentProps, useSyncExternalStore } from "react";
import { RouterProvider } from "react-router";
import { FrameContext } from "./frame/FrameData";
import { StoreContext } from "./store/context";
import type { Opening } from "./store/Opening";
import { useFrameData } from "./store/useFrameData";

interface AppProps {
  readonly router: ComponentProps<typeof RouterProvider>["router"];
  readonly opening: Opening;
}

/** The frame is drawn at once, and the screen in it when the address book is there. */
export function App({ router, opening }: AppProps) {
  const { store } = useSyncExternalStore(opening.subscribe, opening.opened);
  return (
    <StoreContext value={store}>
      <FrameContext value={useFrameData(opening)}>
        <RouterProvider router={router} />
      </FrameContext>
    </StoreContext>
  );
}
