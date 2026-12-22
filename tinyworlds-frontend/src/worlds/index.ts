import { tinyaus } from "./tinyaus";
import { tinybeth } from "./tinybeth";
import { tinycos } from "./tinycos";
import { tinycvg } from "./tinycvg";
import { tinydal } from "./tinydal";
import { tinyfte } from "./tinyfte";
import { tinygtaiii } from "./tinygtaiii";
import { tinygtaiv } from "./tinygtaiv";
import { tinygtav } from "./tinygtav";
import { tinykingslanding } from "./tinykingslanding";
import { tinylas } from "./tinylas";
import { tinylax } from "./tinylax";
import { tinymke } from "./tinymke";
import { tinynyc } from "./tinynyc";
import { tinyphl } from "./tinyphl";
import { tinypit } from "./tinypit";
import { tinyorl } from "./tinyorl";
import { tinyrao } from "./tinyrao";
import { tinysanandreas } from "./tinysanandreas";
import { tinysfo } from "./tinysfo";
import { tinytkf } from "./tinytkf";
import { tinyvicecity } from "./tinyvicecity";
import { tinyvlc } from "./tinyvlc";
import { tinywesteros } from "./tinywesteros";
import { tinywinterfell } from "./tinywinterfell";
import type { World } from "./types";

export type { World, WorldCopy } from "./types";

/**
 * Every world there is, in the order the front page shows them. Adding a city to the site is
 * adding it here (and building it): the front page, the build check and the tests follow.
 */
export const WORLDS: Record<string, World> = {
  tinynyc,
  tinyrao,
  tinyorl,
  tinyfte,
  tinyvlc,
  tinylas,
  tinylax,
  tinydal,
  tinycvg,
  tinypit,
  tinyphl,
  tinycos,
  tinytkf,
  tinyaus,
  tinysfo,
  tinymke,
  tinybeth,
  tinywinterfell,
  tinykingslanding,
  tinywesteros,
  tinygtaiii,
  tinyvicecity,
  tinysanandreas,
  tinygtaiv,
  tinygtav,
};
export const DEFAULT_WORLD = "tinynyc";

/** Not a world: the build of the front page that lists them. */
export const HOME = "home";

/**
 * This build is the front page and its pages, not the maps. NEXT_PUBLIC_TARGET is inlined at
 * build time (the reference must stay literal for that to happen): "home", or "maps" for one
 * build of every world, where each page says which one it is of (`current.ts`, `useWorld()`).
 */
export const IS_HOME = process.env.NEXT_PUBLIC_TARGET?.trim() === HOME;

/**
 * A page's world, by its id. The front page (`HOME`) has none of its own: for it this is the
 * default world, which nothing there shows (see src/site.ts for what the page is). An unknown
 * id is a mistake and throws.
 */
export function worldOf(id: string): World {
  const world = WORLDS[id === HOME ? DEFAULT_WORLD : id];
  if (!world) {
    throw new Error(
      `"${id}" is not a world this viewer knows. Known: ${Object.keys(WORLDS).join(", ")}, or "${HOME}" for the front page.`,
    );
  }
  return world;
}
