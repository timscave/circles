import { startTransition, useOptimistic } from "react";
import { useLocation, useNavigate } from "react-router";

/**
 * A text the screen keeps in its address, such as its filter: Back from a page comes to the list as he
 * left it. A field shows the letter at once, and the address follows.
 */
export function useKept(name: string): readonly [string, (text: string) => void] {
  const { search } = useLocation();
  const navigate = useNavigate();
  const [text, show] = useOptimistic(new URLSearchParams(search).get(name) ?? "");
  const keep = (next: string) =>
    startTransition(async () => {
      show(next);
      const now = new URLSearchParams(search);
      if (next) now.set(name, next);
      else now.delete(name);
      await navigate({ search: now.toString() }, { replace: true, preventScrollReset: true });
    });
  return [text, keep];
}
