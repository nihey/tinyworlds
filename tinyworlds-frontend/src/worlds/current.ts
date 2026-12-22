import { siteOf, type Site } from "@/site";
import { HOME, IS_HOME, worldOf, type World } from ".";

/**
 * The site and the world of the open page, for code that is not a component and only runs in the
 * browser: the page's own `<html data-world>` says which. Components use `useSite()` and
 * `useWorld()` (`components/site-provider.tsx`).
 *
 * One build prerenders every map, so on the server there is no "current" world: there this throws
 * rather than answer with some world, which would bake one city's words into another's page.
 */
export function currentSite(): Site {
  if (IS_HOME) return siteOf(HOME);
  if (typeof document === "undefined")
    throw new Error("No current world while a map is prerendered: use useSite() or useWorld()");
  return siteOf(document.documentElement.dataset.world ?? "");
}

export function currentWorld(): World {
  return worldOf(currentSite().id);
}
