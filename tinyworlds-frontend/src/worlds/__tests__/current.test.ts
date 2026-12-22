import { afterEach, describe, expect, it, vi } from "vitest";
import { currentSite, currentWorld } from "../current";
import { openPage } from "./open-page";

describe("the open page's world", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("is the one the page's <html> names", () => {
    openPage("tinyrao");
    expect(currentWorld().id).toBe("tinyrao");
    expect(currentSite()).toMatchObject({ id: "tinyrao", homeLocale: "pt-BR" });
    openPage("tinyvlc");
    expect(currentWorld().id).toBe("tinyvlc");
  });

  it("is never guessed: not while prerendering, nor on a page that names none", () => {
    expect(() => currentWorld()).toThrow(/prerendered/);
    vi.stubGlobal("document", { documentElement: { dataset: {} } });
    expect(() => currentWorld()).toThrow(/not a world/);
  });
});
