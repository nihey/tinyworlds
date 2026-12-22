import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// The site is a static export, of two builds: the maps, one page per world ("/tinynyc/"), and the
// front page. NEXT_PUBLIC_BASE_PATH is the sub-path all of it is served under, if any; it is
// inlined at build time.
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/+$/, "");

// One app, two kinds of page: the maps (src/app/[world]/page.map.tsx) or the front page that lists
// them and the pages beside it (src/app/**/page.home.tsx). Only the kind this build is for counts
// as a page, so the front page never ships the map engine, nor a map the front page.
const target = (process.env.NEXT_PUBLIC_TARGET ?? "").trim() || "maps";
if (target !== "maps" && target !== "home")
  throw new Error(`NEXT_PUBLIC_TARGET="${target}" is neither "maps" nor "home"`);
if (process.env.NEXT_PUBLIC_WORLD)
  throw new Error(
    "NEXT_PUBLIC_WORLD is gone: one build has every world, each at its own address (/tinynyc/). " +
      "NEXT_PUBLIC_TARGET=home builds the front page.",
  );
if (process.env.NEXT_PUBLIC_DATA_BASE && !process.env.NEXT_PUBLIC_DATA_BASE.includes("{world}"))
  throw new Error(
    'NEXT_PUBLIC_DATA_BASE needs "{world}" where a world\'s id goes: "/{world}/data"',
  );
const cdn = (process.env.NEXT_PUBLIC_DATA_CDN ?? "").trim();
if (cdn && !/^https?:\/\/[^/]+\/?$/.test(cdn))
  throw new Error('NEXT_PUBLIC_DATA_CDN is an origin alone: "https://cdn.example.com"');
if (cdn && !(process.env.NEXT_PUBLIC_DATA_CDN_NAME ?? "").trim())
  throw new Error(
    "NEXT_PUBLIC_DATA_CDN needs NEXT_PUBLIC_DATA_CDN_NAME, who runs it: the privacy policy names them",
  );
const home = target === "home";

// The two builds are served side by side, and each deploy sweeps its own old scripts: the maps'
// are in a folder of their own, "/maps/_next/". (Not in development, which serves one of them.)
const assets = !home && process.env.NODE_ENV === "production" ? `${basePath}/maps` : basePath;

// The worlds that have a hero film of their own, by what is in public/loops/: hero.jpg is the
// first world's (src/worlds: DEFAULT_WORLD), hero-<id>.jpg another's. The front page's hero
// goes round these (src/site.ts: HERO_FILMS), so a world added without a film is simply not in
// it. Set NEXT_PUBLIC_HERO_FILMS by hand to try the hero with fewer.
const loops = path.join(process.cwd(), "public", "loops");
const heroFilms = existsSync(loops)
  ? readdirSync(loops)
      .flatMap((file) => {
        if (file === "hero.jpg") return ["tinynyc"];
        const world = /^hero-([a-z0-9]+)\.jpg$/.exec(file)?.[1];
        return world ? [world] : [];
      })
      .sort()
  : [];

// The front page's pictures that have smaller copies in public/loops/ (`npm run stills`): a
// world's card ("card-tinynyc": -400 and -800.webp) and a hero still ("hero-tinyrao": -960 and
// -1280.webp). Only a picture with all its sizes is offered them (src/site.ts: STILLS), so a
// world added before its copies are made simply keeps its original.
const STILL_WIDTHS: Record<string, number[]> = { card: [400, 800], hero: [960, 1280] };
const stillFiles = existsSync(loops) ? new Set(readdirSync(loops)) : new Set<string>();
const stills = [...stillFiles]
  .flatMap((file) => {
    const match = /^((card|hero)(?:-[a-z0-9]+)?)-\d+\.webp$/.exec(file);
    return match ? [{ name: match[1], kind: match[2] }] : [];
  })
  .filter(({ name, kind }) =>
    STILL_WIDTHS[kind].every((width) => stillFiles.has(`${name}-${width}.webp`)),
  )
  .map(({ name }) => name);

const nextConfig: NextConfig = {
  output: "export",
  pageExtensions: [home ? "home.tsx" : "map.tsx", "tsx", "ts"],
  basePath: basePath || undefined,
  assetPrefix: assets === basePath ? undefined : assets,
  trailingSlash: true,
  images: { unoptimized: true },
  env: {
    NEXT_PUBLIC_TARGET: target,
    NEXT_PUBLIC_ASSETS: assets,
    NEXT_PUBLIC_HERO_FILMS: process.env.NEXT_PUBLIC_HERO_FILMS ?? heroFilms.join(","),
    NEXT_PUBLIC_STILLS: process.env.NEXT_PUBLIC_STILLS ?? [...new Set(stills)].sort().join(","),
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
