import { describe, expect, it } from "vitest";
import { WORLDS } from "@/worlds";
import { defaultPrefs, prefsKey, sanitizePrefs as sanitize } from "../prefs";

const DEFAULT_PREFS = defaultPrefs(WORLDS.tinynyc);
const sanitizePrefs = (value: unknown) => sanitize(value, WORLDS.tinynyc);

describe("each world's own settings", () => {
  it("are kept under the key they always had", () => {
    expect(prefsKey("tinyrao")).toBe("tinyrao.prefs");
    expect(prefsKey("home")).toBe("home.prefs");
  });

  it("start with the world's own sky where it is imagined, and have no live weather there", () => {
    const { tinywinterfell } = WORLDS;
    expect(defaultPrefs(tinywinterfell).weather).toBe(tinywinterfell.weather ?? "clear");
    expect(sanitize({ weather: "live" }, tinywinterfell).weather).not.toBe("live");
    expect(sanitize({ weather: "live" }, WORLDS.tinyrao).weather).toBe("live");
  });

  it("are one object each, as React needs of a store", () => {
    expect(defaultPrefs(WORLDS.tinynyc)).toBe(DEFAULT_PREFS);
  });
});

describe("sanitizePrefs", () => {
  it("falls back to the defaults for junk", () => {
    expect(sanitizePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(sanitizePrefs("nope")).toEqual(DEFAULT_PREFS);
    expect(sanitizePrefs({ theme: "neon", tilt: "yes", tiltStrength: "9" })).toEqual(DEFAULT_PREFS);
    expect(sanitizePrefs({ lang: "fr-FR" })).toEqual(DEFAULT_PREFS);
    expect(sanitizePrefs({ lang: "en" })).toEqual(DEFAULT_PREFS);
  });

  it("keeps valid values and clamps the strength", () => {
    expect(
      sanitizePrefs({ theme: "dark", hoods: true, tiltStrength: 140.4, minimap: false }),
    ).toEqual({
      ...DEFAULT_PREFS,
      theme: "dark",
      hoods: true,
      tiltStrength: 100,
      minimap: false,
    });
  });

  it("starts new visits in Cycle and preserves previously saved lighting choices", () => {
    expect(sanitizePrefs({}).theme).toBe("cycle");
    for (const theme of ["cycle", "system", "light", "dark"]) {
      expect(sanitizePrefs({ theme }).theme).toBe(theme);
    }
  });

  it("starts old real-city settings in Live and remembers manual weather", () => {
    expect(sanitizePrefs({ theme: "dark" }).weather).toBe("live");
    expect(sanitizePrefs({ weather: "snow" }).weather).toBe("snow");
    expect(sanitizePrefs({ weather: "invalid" }).weather).toBe("live");
  });

  it("opens the map north up until the visitor turns it to the street grid", () => {
    expect(DEFAULT_PREFS.view).toBe("north");
    expect(sanitizePrefs({ view: "grid" }).view).toBe("grid");
    expect(sanitizePrefs({ view: "north" }).view).toBe("north");
    expect(sanitizePrefs({ view: "south" }).view).toBe("north");
  });

  it("follows the browser's language unless one was chosen", () => {
    expect(DEFAULT_PREFS.lang).toBe("auto");
    expect(sanitizePrefs({ lang: "es-ES" }).lang).toBe("es-ES");
    expect(sanitizePrefs({ lang: "auto" }).lang).toBe("auto");
  });
});
