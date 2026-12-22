import type { MapEngine } from "./engine";

/** The part of the engine this needs. */
type Drawn = Pick<MapEngine, "on" | "drawn">;

/** How long the first view may keep the rest waiting: on a slow connection its tiles take a while. */
export const AFTER_TILES_MS = 3000;

/**
 * Runs `job` once, when the tiles of the first view are in, so that what a visitor does not see
 * yet (the search index, the areas' outlines, the buildings that light up) does not share the
 * connection with what they do. After `ms` it runs anyway. `now` runs it at once (the search box
 * was opened: its index is wanted now), `cancel` never.
 */
export function afterTiles(
  engine: Drawn,
  job: () => void,
  ms = AFTER_TILES_MS,
): { now: () => void; cancel: () => void } {
  let done = false;
  let off = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => {
    done = true;
    off();
    clearTimeout(timer);
  };
  const now = () => {
    if (done) return;
    cancel();
    job();
  };
  if (engine.drawn) now();
  else {
    off = engine.on("drawn", now);
    timer = setTimeout(now, ms);
  }
  return { now, cancel };
}
