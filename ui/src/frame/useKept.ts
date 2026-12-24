import { startTransition, useOptimistic } from "react";
import { useLocation, useNavigate } from "react-router";

/**
 * The texts the screen keeps in its address, such as its filter: Back from a page comes to the list as he
 * left it. A field shows the letter at once, and the address follows. Used once to a screen: each text
 * is written next to the others as they are shown, since the address may still be behind them.
 */
export function useKept() {
  const { search } = useLocation();
  const navigate = useNavigate();
  const [shown, show] = useOptimistic(search);
  const kept = new URLSearchParams(shown);
  const keep = (name: string, text: string) =>
    startTransition(async () => {
      const next = new URLSearchParams(shown);
      if (text) next.set(name, text);
      else next.delete(name);
      show(next.toString());
      await navigate({ search: next.toString() }, { replace: true, preventScrollReset: true });
    });
  return { kept: (name: string): string => kept.get(name) ?? "", keep };
}
