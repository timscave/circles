/** The links to other places: they open in the system's own program and never in the window. */
const OUTSIDE = ["https:", "mailto:", "tel:"];

export function isOutside(url: string): boolean {
  try {
    return OUTSIDE.includes(new URL(url).protocol);
  } catch {
    return false;
  }
}
