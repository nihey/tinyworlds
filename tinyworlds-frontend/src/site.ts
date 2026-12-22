import type { Locale } from "@/i18n/locale";
import { DEFAULT_WORLD, HOME, IS_HOME, worldOf, WORLDS } from "@/worlds";

/**
 * What a page is, whichever it is: one world's map, or the front page that lists the worlds.
 * Anything that is not about the map itself (settings, language, analytics, donations) asks here
 * rather than asking the world, so it works on the front page too.
 */
export interface Site {
  /** "tinynyc", or "home": the settings namespace, and who a donation or an event is credited to */
  id: string;
  /** the name on the sign */
  name: string;
  /** the half of the wordmark after "tiny" */
  wordmark: string;
  /** the language baked into the HTML, shown until the visitor's own is known */
  homeLocale: Locale;
  /** the brand colour (--taxi) and the ink that reads on it */
  accent: { color: string; ink: string };
}

/** The front page and its pages. It keeps the stylesheet's taxi yellow. */
export const HOME_SITE: Site = {
  id: HOME,
  name: "tinyworlds",
  wordmark: "worlds",
  homeLocale: "en-US",
  accent: { color: "#f7c21b", ink: "#1a1503" },
};

const sites = new Map<string, Site>([[HOME, HOME_SITE]]);

/** The site of a world's id, or of `HOME`: the same object each time. An unknown id throws. */
export function siteOf(id: string): Site {
  let site = sites.get(id);
  if (!site) {
    const { wordmark, homeLocale, accent } = worldOf(id);
    site = { id, name: `tiny${wordmark}`, wordmark, homeLocale, accent };
    sites.set(id, site);
  }
  return site;
}

/**
 * The places that are already worlds of this site, under every name they go by in the languages
 * the interface speaks (the English one first): nothing left to fund there.
 */
export const BUILT_CITIES: string[] = Object.values(WORLDS).flatMap((world) => [
  ...new Set([world.copy["en-US"].city, ...Object.values(world.copy).map((copy) => copy.city)]),
]);

/** The project's source. */
export const GITHUB_URL = "https://github.com/nihey/tinyworlds";

/** Where to write about the project: questions, ideas, a city someone wants to see. */
export const CONTACT_EMAIL = "me@nihey.org";
export const CONTACT_URL = `mailto:${CONTACT_EMAIL}`;

const trimmed = (value: string | undefined) => (value ?? "").trim().replace(/\/+$/, "");

/** Where the front page is, from inside a world. */
export const HOME_URL = (process.env.NEXT_PUBLIC_HOME_URL ?? "").trim() || "/";

/** What the worlds' folders hang from: "" when they sit at the root, as "/tinynyc/". */
export const WORLDS_BASE = trimmed(process.env.NEXT_PUBLIC_WORLDS_BASE);

/**
 * For local development only: where the share cards are when no world is deployed beside the
 * front page ("/og", which is public/og/). Unset in production.
 */
export const CARDS_BASE = trimmed(process.env.NEXT_PUBLIC_CARDS_BASE);

/** A world's own address. */
export const worldUrl = (id: string, base = WORLDS_BASE): string => `${base}/${id}/`;

/** A world's share card, which doubles as its picture on the front page: it is served from the world's own folder. */
export const worldCardUrl = (id: string, base = WORLDS_BASE, cards = CARDS_BASE): string =>
  cards ? `${cards}/${id}.jpg` : `${base}/${id}/og/${id}.jpg`;

/** The sub-path the site is served under: empty at a domain's root. */
export const BASE_PATH = trimmed(process.env.NEXT_PUBLIC_BASE_PATH);

/**
 * The front page's moving pictures (public/loops/, made by tinyworlds-videos). Unlike the share
 * cards they are the front page's own files: only its build needs deploying for them to show.
 */
export const LOOPS_BASE = `${BASE_PATH}/loops`;

/** A world's card loop: its share card's picture, drifting. Silent, a few hundred kB. */
export const worldLoopUrl = (id: string, base = LOOPS_BASE): string => `${base}/${id}.mp4`;

/**
 * The front page's pictures that have smaller copies of themselves in its loops (`npm run
 * stills`): "card-tinynyc" (400 and 800 px wide), "hero-tinyrao" (960 and 1280). The build lists
 * the ones with every size (next.config.ts); one without keeps its original alone.
 */
export const STILLS: ReadonlySet<string> = new Set(
  (process.env.NEXT_PUBLIC_STILLS ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean),
);

/**
 * A world's card picture at the sizes there are, for an `<img srcset>`: the small copies, and
 * the share card itself for the densest screens. Undefined without copies: the card alone.
 */
export const worldCardSrcSet = (
  id: string,
  stills: ReadonlySet<string> = STILLS,
  base = LOOPS_BASE,
): string | undefined =>
  stills.has(`card-${id}`)
    ? `${base}/card-${id}-400.webp 400w, ${base}/card-${id}-800.webp 800w, ${worldCardUrl(id)} 1200w`
    : undefined;

/** The admin pages: part of the front page's build, linked only for an admin who is signed in. */
export const ADMIN_PATH = `${BASE_PATH}/admin/`;

/** The front page's list of worlds and its ranking, from another page of its build ("Your cities"). */
export const CITIES_PATH = `${BASE_PATH}/#cities`;
export const RANKING_PATH = `${BASE_PATH}/#ranking`;

/** The donor's own page ("Your cities"): part of the front page's build, like the admin pages. */
export const ME_PATH = `${BASE_PATH}/me/`;

/** The same page, from inside a world's build: the front page's address, then "me/". */
export const ME_URL = `${HOME_URL.replace(/\/+$/, "")}/me/`;

/**
 * The hall of fame: everyone who gave, and a page for each city. Part of the front page's
 * build, so from inside a world it is the front page's address, then "hall-of-fame/".
 */
export const HALL_URL = IS_HOME
  ? `${BASE_PATH}/hall-of-fame/`
  : `${HOME_URL.replace(/\/+$/, "")}/hall-of-fame/`;

/**
 * The terms of service and the privacy policy: pages of the front page's build, so from inside
 * a world they are the front page's address, then "terms/" or "privacy/".
 */
const LEGAL_BASE = IS_HOME ? BASE_PATH : HOME_URL.replace(/\/+$/, "");
export const TERMS_URL = `${LEGAL_BASE}/terms/`;
export const PRIVACY_URL = `${LEGAL_BASE}/privacy/`;

/** The code's licence (MIT), which the terms point to. */
export const LICENSE_URL = `${GITHUB_URL}/blob/main/LICENSE`;

/**
 * A city's own hall of fame. A page is built for each city whose slug is plain (a-z, 0-9, "-");
 * any other (a name in another script) is shown by the hall of fame itself, asked by `?city=`.
 * (The web server sends a plain slug that has no page yet, a city named since the build, the
 * same way: deploy/nginx.conf.)
 */
export const hallCityUrl = (slug: string, hall = HALL_URL): string =>
  /^[a-z0-9-]+$/.test(slug) ? `${hall}${slug}/` : `${hall}?city=${encodeURIComponent(slug)}`;

/** The front page's own share card (public/og/tinyworlds.jpg, made by the pipeline's `home-card`). */
export const HOME_CARD_PATH = `${BASE_PATH}/og/tinyworlds.jpg`;

/** The picture at the top of the front page: a slow lap over one world, and that lap's first frame. */
export const HERO = {
  world: DEFAULT_WORLD,
  loop: `${LOOPS_BASE}/hero.mp4`,
  still: `${LOOPS_BASE}/hero.jpg`,
} as const;

/**
 * The worlds that have a hero film of their own, by id: the build lists what is in
 * public/loops/ (next.config.ts), so a world added without one is simply not in the hero.
 */
export const HERO_FILMS: string[] = (process.env.NEXT_PUBLIC_HERO_FILMS ?? "")
  .split(",")
  .map((id) => id.trim())
  .filter(Boolean);

/**
 * A world's hero film and its first frame (and that frame's smaller copies, when it has them).
 * The first world's keeps the name it had when the hero showed one city only (the showcase
 * film still takes it by that name).
 */
export const worldHero = (
  id: string,
  base = LOOPS_BASE,
  stills: ReadonlySet<string> = STILLS,
): { loop: string; still: string; srcSet?: string } => {
  const name = id === HERO.world ? "hero" : `hero-${id}`;
  return {
    loop: `${base}/${name}.mp4`,
    still: `${base}/${name}.jpg`,
    // the still as WebP, at the hero's own width and at the film's; the JPEG is the fallback
    ...(stills.has(name) && {
      srcSet: `${base}/${name}-960.webp 960w, ${base}/${name}-1280.webp 1280w`,
    }),
  };
};

/**
 * The worlds the hero goes round: those with a film, in the registry's order. Never none: with
 * no film listed it is the one world it always was.
 */
export function heroSlides(ids: string[], films: string[], lead: string = HERO.world): string[] {
  const filmed = new Set(films);
  const slides = ids.filter((id) => filmed.has(id));
  return slides.length > 0 ? slides : [lead];
}
