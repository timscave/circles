/**
 * Where the picture is looked at from: a zoom and an offset. A place (x, y) of the simulation is drawn
 * at (x·z + cx, y·z + cy), in px from the corner. To move or to zoom changes these three numbers alone.
 */
export interface Camera {
  z: number;
  x: number;
  y: number;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** How far out and in it goes. */
const ZOOM_MIN = 0.1;
const ZOOM_MAX = 4;
/** What shows all of it never comes nearer: three people do not fill the window. */
const FIT_MOST = 1;

const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

/** The box around the first `n` places, or a small one around the middle when there are none. */
export function boundsOf(pos: Float32Array, n: number): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = pos[2 * i]!;
    const y = pos[2 * i + 1]!;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return n > 0 && Number.isFinite(x0) ? { x0, y0, x1, y1 } : { x0: -1, y0: -1, x1: 1, y1: 1 };
}

/** Shows all of `b` in the middle of `room`. */
export function fitTo(b: Box, room: Box): Camera {
  const w = Math.max(1, room.x1 - room.x0);
  const h = Math.max(1, room.y1 - room.y0);
  const z = clampZoom(
    Math.min(FIT_MOST, w / Math.max(1, b.x1 - b.x0), h / Math.max(1, b.y1 - b.y0)),
  );
  return {
    z,
    x: (room.x0 + room.x1) / 2 - ((b.x0 + b.x1) / 2) * z,
    y: (room.y0 + room.y1) / 2 - ((b.y0 + b.y1) / 2) * z,
  };
}

/** Zoomed by `by` about the point (px, py) of the screen, which stays where it is. */
export function zoomAbout(c: Camera, px: number, py: number, by: number): Camera {
  const z = clampZoom(c.z * by);
  const wx = (px - c.x) / c.z;
  const wy = (py - c.y) / c.z;
  return { z, x: px - wx * z, y: py - wy * z };
}

/** With the place (wx, wy) at the point (px, py) of the screen. */
export const centreOn = (wx: number, wy: number, px: number, py: number, z: number): Camera => ({
  z: clampZoom(z),
  x: px - wx * clampZoom(z),
  y: py - wy * clampZoom(z),
});

/** How much larger a mark is drawn: less than the zoom, so that it stays a mark far out and near. */
export const markZoom = (z: number): number => z ** 0.6;

/**
 * Moves `from` towards `to` by the part `k`, or onto it once it is within a hair. Says whether it is
 * still on its way.
 */
export function ease(from: Camera, to: Camera, k: number): boolean {
  const near =
    Math.abs(to.z - from.z) <= 1e-4 * from.z &&
    Math.abs(to.x - from.x) <= 0.05 &&
    Math.abs(to.y - from.y) <= 0.05;
  if (near || k >= 1) {
    from.z = to.z;
    from.x = to.x;
    from.y = to.y;
    return false;
  }
  from.z += (to.z - from.z) * k;
  from.x += (to.x - from.x) * k;
  from.y += (to.y - from.y) * k;
  return true;
}
