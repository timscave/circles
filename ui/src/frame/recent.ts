import { useEffect } from "react";

const KEY = "circles.opened";
const KEPT = 5;

/** The people whose pages were opened last, the latest first. The page keeps this, not the server. */
export function lastOpened(): readonly number[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(ids) ? ids.filter(Number.isInteger) : [];
  } catch {
    return [];
  }
}

/** Keeps the person whose page this is, for the search to offer before anything is typed. */
export function useRemembered(path: string) {
  const person = Number(/^\/people\/(\d+)$/.exec(path)?.[1]);
  useEffect(() => {
    if (!person) return;
    const others = lastOpened().filter((id) => id !== person);
    localStorage.setItem(KEY, JSON.stringify([person, ...others].slice(0, KEPT)));
  }, [person]);
}
