import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { afterTiles } from "../after-tiles";

/** An engine whose first view is drawn when the test says so. */
function fakeEngine(drawn = false) {
  const listeners = new Set<() => void>();
  return {
    drawn,
    on: (_event: string, listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    draw: () => [...listeners].forEach((listener) => listener()),
    listeners,
  };
}

describe("afterTiles", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("waits for the first view, and runs once", () => {
    const engine = fakeEngine();
    const job = vi.fn();
    const { now } = afterTiles(engine, job, 3000);
    vi.advanceTimersByTime(2999);
    expect(job).not.toHaveBeenCalled();
    engine.draw();
    expect(job).toHaveBeenCalledTimes(1);
    now();
    engine.draw();
    vi.advanceTimersByTime(10_000);
    expect(job).toHaveBeenCalledTimes(1);
    expect(engine.listeners.size).toBe(0);
  });

  it("does not wait for ever: a slow connection, or a tab opened in the background", () => {
    const job = vi.fn();
    afterTiles(fakeEngine(), job, 3000);
    vi.advanceTimersByTime(3000);
    expect(job).toHaveBeenCalledTimes(1);
  });

  it("runs at once when it is wanted, or when the view is already drawn", () => {
    const wanted = vi.fn();
    afterTiles(fakeEngine(), wanted).now();
    expect(wanted).toHaveBeenCalledTimes(1);
    const late = vi.fn();
    afterTiles(fakeEngine(true), late);
    expect(late).toHaveBeenCalledTimes(1);
  });

  it("never runs once cancelled: the map is gone", () => {
    const engine = fakeEngine();
    const job = vi.fn();
    const { cancel, now } = afterTiles(engine, job);
    cancel();
    engine.draw();
    now();
    vi.advanceTimersByTime(10_000);
    expect(job).not.toHaveBeenCalled();
  });
});
