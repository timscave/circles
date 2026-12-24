import { Outlet } from "react-router";
import { Button } from "../parts/Button";
import { EmptyState } from "../parts/EmptyState";
import { useFrame } from "./FrameData";
import { Over } from "./over/Over";

/** The screen and what opens over it, once the address book is there. Until then its place is empty. */
export function Screens() {
  const { isOpen, failure } = useFrame();
  if (isOpen) {
    return (
      <>
        <Outlet />
        <Over />
      </>
    );
  }
  if (!failure) return null;
  const { title, text, onAgain } = failure;
  return (
    <EmptyState title={title} action={<Button onClick={onAgain}>Try again</Button>}>
      {text}
    </EmptyState>
  );
}
