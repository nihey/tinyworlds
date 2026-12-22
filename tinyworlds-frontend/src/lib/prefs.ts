/** Settings that stay between visits, per browser. The page works the same without storage. */
import { isLocale, type LocalePref } from "@/i18n/locale";
import { isCondition, type WeatherPref } from "@/map/weather";
import type { World } from "@/worlds";
import { currentSite, currentWorld } from "@/worlds/current";

export type ThemePref = "system" | "light" | "dark" | "cycle";

export interface Prefs {
  minimap: boolean;
  /** neighbourhood lines */
  hoods: boolean;
  tilt: boolean;
  /** 0–100 */
  tiltStrength: number;
  theme: ThemePref;
  weather: WeatherPref;
  /** moving things on the map */
  life: boolean;
  /** the interface's language; "auto" follows the browser */
  lang: LocalePref;
  /** which way the map is turned, in a world drawn both ways (`World.turn`): north up, or to its street grid */
  view: MapView;
}

/** North up, or turned to the city's street grid (the map as it was first drawn). */
export type MapView = "north" | "grid";

/** One namespace per world (and one for the front page), so worlds on one origin keep their own settings. */
export const prefsKey = (siteId: string): string => `${siteId}.prefs`;

const defaults = new Map<World, Prefs>();

/** A world's settings before any is chosen: the same object each time, as React's stores need. */
export function defaultPrefs(world: World): Prefs {
  let prefs = defaults.get(world);
  if (!prefs) {
    prefs = {
      minimap: true,
      hoods: false,
      tilt: true,
      tiltStrength: 50,
      theme: "cycle",
      weather: world.fictional ? (world.weather ?? "clear") : "live",
      life: true,
      lang: "auto",
      view: "north",
    };
    defaults.set(world, prefs);
  }
  return prefs;
}

/** Keeps what is valid in a stored value and fills the rest with the world's defaults. */
export function sanitizePrefs(value: unknown, world: World): Prefs {
  const out: Prefs = { ...defaultPrefs(world) };
  if (typeof value !== "object" || value === null) return out;
  const v = value as Record<string, unknown>;
  if (typeof v.minimap === "boolean") out.minimap = v.minimap;
  if (typeof v.hoods === "boolean") out.hoods = v.hoods;
  if (typeof v.tilt === "boolean") out.tilt = v.tilt;
  if (typeof v.life === "boolean") out.life = v.life;
  if (typeof v.tiltStrength === "number" && Number.isFinite(v.tiltStrength))
    out.tiltStrength = Math.min(100, Math.max(0, Math.round(v.tiltStrength)));
  if (v.theme === "cycle" || v.theme === "system" || v.theme === "light" || v.theme === "dark")
    out.theme = v.theme;
  if (isCondition(v.weather) || (v.weather === "live" && !world.fictional)) out.weather = v.weather;
  if (v.lang === "auto" || isLocale(v.lang)) out.lang = v.lang;
  if (v.view === "north" || v.view === "grid") out.view = v.view;
  return out;
}

function read(): Prefs {
  const world = currentWorld();
  try {
    const raw = localStorage.getItem(prefsKey(currentSite().id));
    return raw ? sanitizePrefs(JSON.parse(raw), world) : defaultPrefs(world);
  } catch {
    return defaultPrefs(world); // private window, or storage blocked
  }
}

// one page, one world: the page is loaded anew on the way to another
let current: Prefs | null = null;
const listeners = new Set<() => void>();

function onStorage(e: StorageEvent): void {
  if (e.key !== prefsKey(currentSite().id)) return;
  current = read(); // changed in another tab
  for (const listener of listeners) listener();
}

export const prefsStore = {
  subscribe(listener: () => void): () => void {
    if (listeners.size === 0) window.addEventListener("storage", onStorage);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) window.removeEventListener("storage", onStorage);
    };
  },
  getSnapshot(): Prefs {
    return (current ??= read());
  },
  set(patch: Partial<Prefs>): void {
    current = sanitizePrefs({ ...prefsStore.getSnapshot(), ...patch }, currentWorld());
    try {
      localStorage.setItem(prefsKey(currentSite().id), JSON.stringify(current));
    } catch {
      /* this visit only */
    }
    for (const listener of listeners) listener();
  },
};
