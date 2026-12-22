import { vi } from "vitest";

/** For tests of code that runs in an open page: `<html data-world>` says which world it is of. */
export function openPage(world: string): void {
  vi.stubGlobal("document", { documentElement: { dataset: { world } } });
}
