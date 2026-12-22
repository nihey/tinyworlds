# One Viewer Build Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the 25 maps once instead of 25 times, and let them share their scripts.

**Architecture:** The viewer has two build targets: `maps` (every world, one page each, `app/[world]/`) and `home` (the front page and its pages, as before). The world stops being a build-time constant: a component reads it from React context (`useWorld`, `useSite`), and code that only runs in the browser reads it from `<html data-world>` (`currentWorld`). While a map is prerendered `currentWorld` throws, so a page can never be baked with another world's words. The maps' scripts are served from one folder, `/maps/_next/`.

**Tech Stack:** Next.js 16 static export (dynamic root layout, `generateStaticParams`, `assetPrefix`), React 19, vitest, bash + rsync.

## Global Constraints

- Addresses do not change: `/<world>/`, `/<world>/og/<world>.jpg`, `/<world>/data/`, the front page's pages.
- What is baked into each map's HTML does not change: title, description, share card, canonical, `<html lang>`, accent, icon, the splash in the world's home language.
- Settings keep their keys in local storage (`<world>.prefs`, `home.prefs`).
- The front page ships no map engine, and a map none of the front page's code.
- No interface string outside the dictionaries; nothing of where the site runs in a tracked file.

## Review Focus

- A map prerendered with another world's name, language or accent: Task 2's build check compares every page's HTML with its world's own copy.
- Hydration differing from the HTML (language, settings defaults, an imagined world's weather): Task 2 opens five unlike worlds in a browser and expects no console error.
- One world deployed alone while the others still use older scripts: Task 3 never deletes scripts then.
- Another world's settings read or written: Task 1 pins the key.
- A stale script or environment that still sets `NEXT_PUBLIC_WORLD`: the build stops and says what to do.

---

### Task 1: The world as a value

**Files:** Create `src/worlds/current.ts`, `src/components/site-provider.tsx`, `src/worlds/__tests__/current.test.ts`. Modify `src/worlds/index.ts`, `src/site.ts`, `src/lib/prefs.ts`, `src/i18n/index.ts`, `src/map/{data,engine,search,walker}.ts`, and every component and hook that read `WORLD` or `SITE_*`.

**Interfaces (produces):**
- `siteOf(id: string): Site` with `Site = { id, name, wordmark, homeLocale, accent }`; `worldOf(id: string): World` (`home` answers the default world, as before)
- `currentWorld(): World`, `currentSite(): Site`: from `<html data-world>`; on the server they throw in the `maps` build
- `<SiteProvider id>`, `useSite(): Site`, `useWorld(): World`
- `prefsKey(siteId: string): string`, `defaultPrefs(world: World): Prefs` (the same object each time)

- [ ] Tests: `siteOf`/`worldOf` for a world, `home` and an unknown id; `currentWorld` reads the document and throws without one; `prefsKey("tinyrao") === "tinyrao.prefs"`; `defaultPrefs` of an imagined world has its own sky
- [ ] Implement; `WORLD` and the `SITE_*` constants are gone, so the compiler lists every use
- [ ] `npm run typecheck && npm test && npm run lint`

### Task 2: Two targets, one page per world

**Files:** Create `src/components/site-shell.tsx`, `src/app/layout.home.tsx`, `src/app/[world]/layout.map.tsx`, `src/app/[world]/page.map.tsx`, `scripts/check-maps.mjs`. Delete `src/app/layout.tsx`, `src/app/page.map.tsx`. Modify `next.config.ts`, `src/lib/font-preloads.ts` users, `scripts/preview.mjs`.

- `NEXT_PUBLIC_TARGET` is `maps` (default) or `home`; any other value, or `NEXT_PUBLIC_WORLD`, fails the build
- `NEXT_PUBLIC_DATA_BASE` is a pattern with `{world}` in it: `/data/{world}` by default, `/{world}/data` in production
- The `maps` build's `assetPrefix` is `/maps`

- [ ] `scripts/check-maps.mjs`: for every world, the page's title, description, language, accent, share card, canonical and icon are its own
- [ ] Build both targets, run the check, open five worlds in a browser

### Task 3: Deploy, tools and docs

**Files:** Modify `deploy/deploy.sh`, `deploy/release-test.sh`, `deploy/README.md`, `dev.sh`, `.github/workflows/check.yml`, `.claude/skills/build-city/`, `tinyworlds-videos/` (viewer addresses), the `CLAUDE.md` files, `README.md`.

- Scripts go up first, then the pages; old scripts are deleted last, and only by `all`
- [ ] Release test: scripts before pages, deletion after them, one world alone deletes none
- [ ] Every project's checks
