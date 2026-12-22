# tinyworlds-frontend

The map viewer: a Next.js 16 static export that draws the tiles and indexes written by
`tinyworlds-pipeline` into `public/data/<world>/`. No auth, no server of its own at runtime.
One build is one **target**: a **world** — the cities `tinynyc`, `tinyrao`, `tinyorl`, `tinyfte`
(El Calafate), `tinyvlc` (Valencia), `tinylas` (Las Vegas), `tinylax` (Los Angeles), `tinydal`
(Dallas), `tinycvg` (Cincinnati), `tinypit` (Pittsburgh), `tinyphl` (Philadelphia), `tinycos`
(Colorado Springs), `tinytkf` (Truckee), `tinyaus` (Austin), `tinysfo` (San Francisco),
`tinymke` (Milwaukee), `tinybeth` (Bethlehem, Pennsylvania), and three
places that do not exist, `tinywinterfell`,
`tinykingslanding` and `tinywesteros` (the whole known world) — or `home`, the front page that
lists the worlds. The interface speaks the visitor's language (English, Brazilian
Portuguese, Spanish), decided in the browser. Donations are optional: payment links, and, when
`tinyworlds-api` is deployed, a list of cities being funded (GraphQL; Apollo Client for the checkout).
With the API, every page also reports the steps of the donation funnel, and the front page's
build carries the admin pages (`/admin/`) where signed-in admins read it.

@AGENTS.md

## Commands

```bash
npm run dev          # the maps: http://localhost:3000/tinynyc/, /tinyrao/, …; data from public/data/<world>
NEXT_PUBLIC_TARGET=home NEXT_PUBLIC_CARDS_BASE=/og npm run dev   # the front page, http://localhost:3000/
npm run build        # static export → out/ (every map; with NEXT_PUBLIC_TARGET=home the front page)
npm run check-maps   # after a maps build: every page in out/ has its own world's words
npm run preview      # serve out/ like production, with the data in public/data (port 4173)
npm run lint         # eslint + prettier --check      (lint:fix to fix)
npm run typecheck    # next typegen (route types such as LayoutProps) + tsc
npm test             # vitest
npm run email-images # public/email/: the API's mails' pictures (the wordmark, the three badges)
npm run stills       # public/loops/: the front page's pictures at its sizes, and the hero's previews
```

### Environment (all inlined at build time)

| Variable                                                      | Default                    | Meaning                                                                                                                                |
| ------------------------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_TARGET`                                          | `maps`                     | the build: `maps`, every world, or `home`, the front page and the pages beside it; anything else fails the build                       |
| `NEXT_PUBLIC_BASE_PATH`                                       | empty                      | sub-path the whole site is served under, if any                                                                                        |
| `NEXT_PUBLIC_DATA_BASE`                                       | `<base path>/data/{world}` | URL prefix of a world's data folder, `{world}` being its id (`/{world}/data`)                                                          |
| `NEXT_PUBLIC_DATA_CDN` / `NEXT_PUBLIC_DATA_CDN_NAME`          | unset                      | origin of a CDN for the maps' data, and who runs it (the privacy policy names them; required with it); unset = the site serves its own |
| `NEXT_PUBLIC_SITE_URL`                                        | unset                      | site origin, for share cards; unset = text-only card                                                                                   |
| `NEXT_PUBLIC_ANALYTICS_SRC` / `NEXT_PUBLIC_ANALYTICS_SITE_ID` | unset                      | tracker script URL and site id; unset = no analytics                                                                                   |
| `NEXT_PUBLIC_GTM_ID`                                          | unset                      | Google Tag Manager container id (`GTM-XXXXXXX`); unset = nothing from Google is loaded                                                 |
| `NEXT_PUBLIC_DONATE_URL`                                      | unset                      | payment link (hosted checkout) in English, and the fallback for the other languages                                                    |
| `NEXT_PUBLIC_DONATE_URL_PT` / `NEXT_PUBLIC_DONATE_URL_ES`     | unset                      | the same checkout in Portuguese / Spanish                                                                                              |
| `NEXT_PUBLIC_API_URL`                                         | unset                      | GraphQL endpoint of `tinyworlds-api`: a URL or a same-origin path (`/api/graphql`)                                                     |
| `NEXT_PUBLIC_HOME_URL`                                        | `/`                        | where the front page is, for the "All cities" link inside a map                                                                        |
| `NEXT_PUBLIC_WORLDS_BASE`                                     | empty                      | what the worlds' folders hang from on the front page (`""` → `/tinynyc/`)                                                              |
| `NEXT_PUBLIC_CARDS_BASE`                                      | unset                      | **dev only**: take the front page's card pictures from one folder (`/og`)                                                              |
| `NEXT_PUBLIC_HERO_FILMS`                                      | what is in `public/loops/` | the worlds the front page's hero shows, comma-separated; set by `next.config.ts`, by hand only to try the hero with fewer              |
| `NEXT_PUBLIC_STILLS`                                          | what is in `public/loops/` | the front page's pictures that have smaller copies (`card-tinynyc`, `hero-tinyrao`); set by `next.config.ts`                           |

Production builds:

```bash
# → every map: out/<world>/, their scripts in out/_next/ (served at /maps/_next/)
NEXT_PUBLIC_DATA_BASE='/{world}/data' \
NEXT_PUBLIC_SITE_URL=https://example.com NEXT_PUBLIC_API_URL=/api/graphql \
NEXT_PUBLIC_DONATE_URL=https://donate.stripe.com/test_example npm run build

NEXT_PUBLIC_TARGET=home NEXT_PUBLIC_SITE_URL=https://example.com npm run build   # → the site root
```

Analytics (`src/components/analytics.tsx`) is optional and env-driven: no tracker URL, site id
or container id lives in the source. There are two kinds, each loaded only when its variables
are set: a cookieless tracker that takes a `data-site-id` (Rybbit), and a Google Tag Manager
container. Google Analytics is a tag set up inside the container, not in this code, and unlike
the rest of the site it sets cookies, so the container waits for consent (`lib/consent.ts`,
`components/consent/google-tag-manager.tsx`):

- A visitor whose browser is on a European time zone (or hides its zone: none, UTC) is asked
  first, by a sign at the foot of the page, and nothing from Google loads until they say yes.
  Anyone else gets the container at once. A no, from anyone, is kept and honoured everywhere.
  The sign links the privacy policy, which says all of this.
- The answer lives in `localStorage` (`tinyworlds.consent`, shared by every world). "Cookie
  settings" (About in a map, the footers of the front page, the hall of fame, "Your cities"
  and the legal pages, and the privacy policy's own text) puts the question up again; a no then
  also tells the running tags and deletes the `_ga` cookies.
- `loadTagManager` puts Google's consent defaults at the front of the data layer before
  `gtm.js` loads: analytics cookies denied in the EU, EEA, UK and Switzerland by Google's own
  idea of where the visitor is (for anyone the time zone missed), allowed elsewhere, ads denied
  everywhere; then the visitor's yes, then `gtag('js')`.
- The consent store is a `useSyncExternalStore` whose server snapshot is "not ready": nothing
  loads and nothing is asked while the page is prerendered or hydrating.

The map rewrites the URL hash whenever a pan settles; it does so through `writeHash()`
(`src/map/hash.ts`), which calls `History.prototype.replaceState` so trackers that wrap
`history.replaceState` (Tag Manager's history-change trigger and Google Analytics' page-change
measurement among them) do not log each pan as a page view. Never call `history.replaceState`
directly for the hash.

Every data URL goes through `dataUrl()` in `src/map/data.ts`, which prefixes the data base and
appends a version: `?v=<manifest.build>` for the tiles and the minimap (the render's),
`?v=<manifest.indexes>` for the indexes, the sights' texts and their pictures (which change
without a render; `parseManifest` falls back to `build` for a manifest without it). `public/data/` is generated and gitignored: move it out of the way
before `next build` (the export would copy every tile into `out/`); without it the page shows the
"map didn't load" dialog. `public/og/<world>.jpg` (1200×630 share cards, made by the pipeline) is
committed and must stay; so are `public/og/tinyworlds.jpg` (the front page's own share card, the
pipeline's `home-card`), `public/loops/` (the front page's moving pictures, made by
`tinyworlds-videos`: `<world>.mp4`, and a hero film and its still per world, `hero.{mp4,jpg}`
and `hero-<world>.{mp4,jpg}`) and `public/email/`: the pictures
the API's mails show (`tinyworlds-api/CLAUDE.md`, Mails), loaded from the site's root, so the
front page's build serves them. `wordmark.png` (Tiny5's letters, "tiny" paper white and
"worlds" taxi yellow, on the mail band's dark, baked in so a client that recolours the band
cannot leave white on white; 2×) and `founding.png`, `first-stone.png`, `keystone.png`
(the badges' maps of `pixel-art.ts` at 3×, nearest neighbour) are made by
`scripts/email-images.mjs` (`npm run email-images`, Node 22.18+: it imports the `.ts` maps);
run it after changing the art, and commit what it writes. **The front page's pictures at its
own sizes** are committed too, made by `scripts/stills.mjs` (`npm run stills`, sharp) from the
originals, smaller and as WebP, never redrawn: `public/loops/card-<world>-{400,800}.webp` (a
world's share card, for its card), `public/loops/hero[-<world>]-{960,1280}.webp` (a hero
still) and `src/lib/hero-previews.json` (each hero still in a few hundred bytes, read only by
the build). Run it after a share card, a hero film or a world changes, and commit what it
writes; a picture without its copies keeps its original (`NEXT_PUBLIC_STILLS`).

## Layout

```
src/
├── app/                 # globals.css and two sets of pages: [world]/{layout,page}.map.tsx (the
│                        # maps) and layout.home.tsx, page.home.tsx (the front page). Both layouts
│                        # are components/site-shell.tsx (fonts, metadata, theme script, accent);
│                        # admin/page.home.tsx: the admin pages, in the front page's build only;
│                        # lists/leave/page.home.tsx: what a mail's leave link opens;
│                        # not-found.home.tsx: the site's 404.html (an address that leads nowhere);
│                        # hall-of-fame/page.home.tsx and hall-of-fame/[city]/page.home.tsx:
│                        # the hall of fame and a city's own, likewise; terms/page.home.tsx and
│                        # privacy/page.home.tsx: the terms of service and the privacy policy
├── site.ts              # what a page is (`siteOf`: a world or the front page): id, name, home language,
│                        # accent, GITHUB_URL, CONTACT_EMAIL, TERMS_URL, PRIVACY_URL, where the
│                        # worlds and their cards are
├── legal/               # the terms' and the privacy policy's texts, in the three languages
│                        # (terms.ts, privacy.ts; types.ts, parts.ts: their links), the date
│                        # (updated.ts) and the pages' metadata
├── worlds/              # one config per world + index.ts (`WORLDS`, `worldOf`, `IS_HOME`) and
│                        # current.ts (`currentWorld`: the open page's, in the browser only)
├── i18n/                # the interface's words: types.ts (the contract), en.ts, pt-BR.ts,
│                        # es-ES.ts, locale.ts (which language), index.ts (`localeStore`)
├── map/                 # the engine and everything pure: no React in here
│   ├── manifest.ts      # contract types + parseManifest (source of truth: root CLAUDE.md)
│   ├── projection.ts    # lon/lat ↔ map px
│   ├── bitset.ts tiles.ts hash.ts hoods.ts data.ts
│   ├── search.ts search-rules.ts   # matching; per-language abbreviations and number forms
│   ├── other-worlds.ts  # the site's other maps a search names ("Winterfell" on Westeros)
│   ├── engine.ts        # MapEngine
│   ├── life.ts          # ferries and flights
│   ├── sights.ts sight-state.ts   # the buildings that light up, and which one is lit or pinned
│   ├── quiz.ts          # Guess the building's questions (quiz.<locale>.json): parseQuiz
│   ├── person.ts        # the street walk's little person, one character per pixel
│   ├── walker.ts        # the walk on the map: the ways lit under the carried person
│   └── __tests__/
├── walk/                # the street walk (below): pure simulation, its data, and render/
│                        # (three.js); reached only through import()
├── components/map/      # the signs: search (with the way back to the front page), tool
│                        # column, minimap, settings, about, …
├── components/walk/     # the street walk's screen (walk-screen.tsx, by import() only), its
│                        # signs, minimap, wasted screen, controls menu and touch pad; the
│                        # person in the tool column (walk-person.tsx)
├── components/donate/   # the donate sign: city picker, amount picker, live funding bar;
│                        # "Build the next city" (build-next.tsx), a city's card and its
│                        # wall of stones (city-fund-card.tsx, stone-wall.tsx)
├── components/styles.ts # the buttons the front page and "Your cities" share, as class lists
├── components/home/     # the front page: landing.tsx and its pieces (section-head,
│                        # world-catalogue, world-card, site-numbers), moving-picture.tsx
│                        # (a still that comes alive: the hero and the cards),
│                        # benefactor-wall.tsx (everyone who gave: columns down the sides,
│                        # or a strip) and drift.tsx (a list that drifts by)
├── components/benefactors/ # a city's benefactors (panel, sign, stone grid), the badges' pixel
│                        # art, benefactor-link.tsx (one of a benefactor's links) and
│                        # brought-by.tsx (the gold plaque of a city its benefactors brought)
├── components/hall/     # the hall of fame: hall-of-fame.tsx (figures, the cities brought by
│                        # their benefactors, everyone, the other cities), city-hall.tsx (one
│                        # city's), hall-cards.tsx, hall-frame.tsx
├── components/me/       # "Your cities" (/me/): me-app.tsx (signed in or not), me-page.tsx,
│                        # your-cities.tsx, your-links.tsx, badges.tsx, keep-exploring.tsx,
│                        # name-editor.tsx
├── components/sign-in/  # the one sign-in sheet (admins and donors): a link or a 6-digit code
├── components/admin/    # the admin pages: admin-app.tsx (signed in or not),
│                        # funnel-report.tsx (the steps, the cities by visits, the days),
│                        # names.tsx (donors' names and their links: hide and show),
│                        # list-counts.tsx (how many wait on each list: counts only)
├── components/lists/    # the waiting lists: join-sign.tsx (the sign "Tell me" opens),
│                        # tell-me-button.tsx (a city's button and its "N waiting"),
│                        # new-cities-button.tsx, leave-page.tsx (/lists/leave/); their hooks
│                        # are in hooks/: use-lists.ts (the donor's lists, and joining),
│                        # use-join-return.ts (the front page opened from a join's link)
├── components/consent/  # Google Tag Manager behind the cookie question
├── components/legal/    # the legal pages (legal-page.tsx, legal-text.tsx) and the footers'
│                        # links to them (legal-links.tsx)
├── components/ui/       # shadcn/ui
├── hooks/               # useI18n, usePrefs, useTheme, useMilestones, useDocumentLanguage,
│                        # useFunnelVisit, usePresence, useWorldVisits, useWall,
│                        # useAdminSession, useLists, useJoinReturn, useStreetWalk (the
│                        # walk as the map sees it), …
└── lib/                 # prefs.ts (settings, localStorage "<site>.prefs"), donate.ts (pure
                         # donation logic: links, amounts, the checkout input), city-picker.ts
                         # (pure: what the picker offers, the bar preview, the ranking),
                         # city-catalogue.ts (well-known cities to pick from), milestones.ts
                         # (the cities being funded, plain fetch), donate-api.ts (the
                         # checkout: Apollo Client; imported lazily), home-build.ts (what
                         # the front page's build bakes in), funnel.ts (the visit and the
                         # steps it reports), visits.ts (each world's visits: the cards'
                         # words and order, the map's "still here"), admin.ts (pure: the
                         # session, the funnel's arithmetic), sign-in-api.ts (REST sign-in:
                         # link, code; lazy),
                         # admin-api.ts (the report; lazy), site-events.ts (what the page
                         # analytics hear), consent.ts (who is asked before Google's tags
                         # load, and loading them), links.ts (pure: a benefactor's links as
                         # the API says them, what a link may be), wall.ts (everyone who
                         # gave: the request, its answer, the two sides), hall.ts (the hall
                         # of fame's questions and answers, its cities and figures),
                         # hall-build.ts (the same, asked by the build to bake the pages),
                         # brought-by.ts (pure: which cities their benefactors brought),
                         # lists.ts (pure: a list's key, the join waiting for a sign-in in
                         # localStorage "tinyworlds.join", the leave link's states),
                         # lists-api.ts (myLists, joinList, leaveList, leaveListWithToken; lazy)
```

## Targets: worlds and the front page

- **Two builds**, by `NEXT_PUBLIC_TARGET`: `maps` (every world, one page each,
  `app/[world]/`) and `home`. `next.config.ts` makes only the `*.map.tsx` or the `*.home.tsx`
  files pages and layouts (through `pageExtensions`). So the front page ships no map engine and a
  map ships no front page. Do not import one from the other.
- **There is no world for the build as a whole.** A component asks for its page's:
  `useWorld()`, `useSite()` (`components/site-provider.tsx`; `site-shell.tsx` provides it). Code
  that is not a component and only runs in the browser asks `currentWorld()`, `currentSite()`
  (`worlds/current.ts`), which read `<html data-world>` and **throw while a page is prerendered**:
  a world picked by default there would be baked into every other world's page. So never read them
  at the top of a module, and pass a world in where a function can take one. `npm run check-maps`
  reads the build and compares each page's words with its world's; `deploy.sh` runs it.
- **The maps share their scripts**, at `/maps/_next/` (`assetPrefix`): going from one map to
  another downloads the page and the data only. They are a folder apart from the front page's
  `/_next/` because each deploy sweeps its own old ones.
- **An address that leads nowhere** gets the front page's `404.html` (`app/not-found.home.tsx`,
  `components/home/not-found-page.tsx`; `error_page` in `deploy/nginx.conf`, still a 404,
  `noindex`). A world's address is easy to guess, so the page reads it (`guessAddress` in
  `lib/not-found.ts`): `/tinyparis/` (or `/paris/`, `/tinysaopaulo/`) names a city that is not
  built, by the ranking's names and slugs or the catalogue's spellings, and the page says so,
  with what it has of its goal and "Donate to Paris", which opens the donate sign with it
  chosen; `/tinynewyork/` or a page under a world (`/tinynyc/old/`) links to that world's map;
  anything else says there is nothing there, with the list of cities and the empty lot's
  "A city that is not here?". Nothing is guessed while it is prerendered.
- **`src/worlds/`** is the registry: `WORLDS` lists every world in the order the front page shows
  them. Adding a world = one file there, one entry in `WORLDS`, a data set and a share card
  (`public/og/<id>.jpg`); the front page, the build check and the tests follow.
- **`src/site.ts`** answers "what is this page" for code that is not about a map (settings,
  language, analytics, donations): a `Site`, whose `id` is the world's or `"home"` (`HOME`). On
  the front page `useWorld()` is only a stand-in (the default world) that nothing shows: use
  `useSite()`, or `HOME` and `HOME_SITE` in what only the front page has.
- **The front page** (`components/home/landing.tsx`) opens with a wordmark and links to the
  catalogue and funding. The split panorama leads to the site figures, funding list, searchable
  catalogue (`world-catalogue.tsx`), benefactors, open source, and the footer. `#cities` opens the
  catalogue and `#imagined` selects its imagined-places filter.
- **The front page is baked, then asks again** (`lib/home-build.ts`, as the hall of fame is):
  `page.home.tsx` is an async page that asks the API when the build runs (every world's visits,
  the cities being funded, the wall) and hands it to `Landing` as `initial`. So the page opens
  whole and **in its final order**: the hero's first city, the catalogue's cards, the figures,
  the funding list and the benefactors are in the HTML, and nothing moves or changes places
  when the API answers. Once open, each part asks again at once (`useWorldVisits`,
  `useMilestones`, `useWall` take what was baked as their first state) and shows what is true
  now; a failed answer keeps what was baked. Who was exploring is never baked (it would be a
  day old): the live figures wait for the page's own answer. The build never fails for it: an
  API that does not answer leaves that part to load as it always did. The daily run
  (`deploy.sh release --fresh-home`) keeps what is baked a day old at most. The build also
  bakes the hero's first picture's preview (`hero-previews.json`): it lies blurred under that
  picture until the picture is there, so the hero never opens on an empty frame.
- **A world's card** (`world-card.tsx`) is one link to the world, another build (`/<id>/`): the
  link is the card's name, stretched over the whole card, and the Benefactors button lies over
  it as its sibling, never inside it. Its picture is the world's share card, served from the
  world's own folder: `/<id>/og/<id>.jpg` (a world whose card is not there yet shows its
  wordmark on a plain plate). Its foot says in words what can be done: "Explore", and
  "Benefactors" for a world the API knows a city for. Under the pointer the card lifts and is
  ringed in the world's own colour. `SmallWorldCard` is the same in a few words (picture, name,
  visits), for "Your cities".
- **A city its benefactors brought is praised on its card** (`brought`, from
  `broughtByWorld(milestones)` in `landing.tsx`): a gold bar along the card's top and, under
  its words, the plaque (`BroughtByPlaque`: the founders' pixel flag, "Brought to you by 2
  benefactors, who donated $35", the people and the sum in taxi yellow), which lies over the
  card's link as the Benefactors button does, leads to the city's hall of fame and takes that
  button's place. `broughtBy` (`lib/brought-by.ts`, pure) decides which: a city that is BUILT,
  with its world, whose gifts met its goal; the people are the API's `benefactorCount` (a
  donor once), or the gifts where an older API does not say. The sentence agrees with how many
  they are in each language (`hall.broughtBy`, with `hall.people` inside it).
- **The figures under the hero** (`site-numbers.tsx`, with an API): how many worlds (the
  registry's count, at once), every visit they have had and how many are exploring now
  (`siteTotals` over `worldVisits`; the latter only above `LIVE_SHOWN_ABOVE`), and how many
  cities can still be given to (the funded and the ranked of `rankCities`). A figure takes its
  place when its number arrives and is left out if it never does; the strip is as tall from the
  first paint as it will be with all four, so nothing below it moves.
- **Everyone who gave to a city is on the front page, as "Our Benefactors"**
  (`benefactor-wall.tsx`, with an API;
  `useWall` asks `benefactorWall` once, with a plain `fetch`). A plaque each, the largest gifts
  first: a name, the sum in the accent, the cities (each opens that city's benefactors; two
  by name, then "+2 more"), and a named benefactor's links (below). An unnamed gift is
  "Anonymous" with what it gave and where. Last comes an empty lot, "Your name here", which
  opens the donate sign (only where donations are taken).
  - **From 110rem wide** (`WallColumns`): a column fixed down each side of the page, beside its
    84rem column (10.5 to 15.5rem wide), the wall dealt
    left and right in turn (`wallSides`). A link is a card: its picture, when it has one to
    show, across the plaque, then icon, title and host. Over the left column, "Our
    Benefactors"; over the right one, across the page from it, the way to the hall of fame.
    Both stand level with the page's own links and the plaques begin level with the hero, so
    the columns read as part of the page.
  - **Narrower** (`WallStrip`): "Our Benefactors", what the list is and the way to the hall
    of fame on one line, then a horizontally scrollable row below funding. Every plaque is
    116 px high, with compact link previews beneath the name and cities. Empty plaques reserve
    the row's height during loading. A failed answer leaves the invitation alone.
  - **The side columns drift** (`drift.tsx`, `.drift` in `globals.css`) when there is more than fits:
    the list is then in the page twice, the second copy `inert` and hidden from screen
    readers, and the track moves by exactly one copy (16 px a second), so the loop has
    no seam. It comes out of the fog and goes back into it (a
    mask). It stands still under the pointer and while anything in it has the focus, and
    never moves under `prefers-reduced-motion`: there it is one list, scrolled by hand. The
    columns are not scroll containers otherwise, so the wheel over them scrolls the page.
- **The front page's pictures move** (`components/home/moving-picture.tsx`). Each card plays
  its world's loop (`/loops/<id>.mp4`, 800 × 420, silent, a few hundred kB) over its share card:
  the loop opens on the card's own framing, wordmark included, and drifts round an ellipse back
  to it, so the still hands over to the film unseen and the film loops unseen. The still comes
  in the size the card is shown at (`srcset`, `worldCardSrcSet`: 400 or 800 px of WebP, the
  share card itself for the densest screens), so the catalogue costs a few hundred kB rather
  than a dozen MB. No film is fetched before the page's `load` event: the stills and the code
  come first.
  A loop is fetched only once the still or its fallback is ready, at least 40% of its frame
  is on screen (`IntersectionObserver`), and it is the one being shown (`active`). It plays while it stays there
  and is never fetched under `prefers-reduced-motion` or `Save-Data`; if it is missing or
  cannot play, the still stays. The loops are the front page's own files (`LOOPS_BASE` in
  `site.ts`), unlike the share cards: `deploy/deploy.sh home` is all they need, and a world's
  folder does not carry them.
- **The split hero** (`hero-carousel.tsx`) keeps the headline beside the panorama on large
  screens and below it on narrow screens. Its Explore link and city caption follow the
  visible slide. The carousel walks the visit-ranked worlds that have hero films
  (`heroSlides` and `worldHero`). It waits 8 seconds before preparing the next still and
  crossfades after decode. The first still is eager and high priority, in WebP at the size the
  panorama is shown (`worldHero(id).srcSet`: 960 or 1280 px; the JPEG is the fallback). Previous and next, arrow keys within the
  control group, and pause/play allow manual control. Autoplay holds while hovered, focused,
  hidden, or off-screen. Reduced motion and Save-Data keep it manual.
- **Each card says how visited its world is** (with an API): "41,203 visits" under the card's
  text, and "● 23 exploring now" beside it once more than ten (`LIVE_SHOWN_ABOVE`) have that
  map open (`visitsLine` in `lib/visits.ts`, numbers in the visitor's way of writing them).
  `useWorldVisits` asks `worldVisits` for every world in the registry with a plain `fetch`
  (5 s timeout), at once and then every 30 s while the page is in view; a failed answer leaves
  the last numbers. The catalogue and carousel share one total-visit ranking (`byVisits`,
  `heroOrder`): the visits baked into the page, or, when the build had none, the **first**
  answer's. The registry supplies the fallback order and breaks ties. Later answers update the
  numbers while keeping the order stable.
- **The front page's share card** is its own picture, `public/og/tinyworlds.jpg`
  (`HOME_CARD_PATH`): six cities in leaning slices under the wordmark, not a world's card.
- Inside a map, the arrow at the left of the search sign (and "All cities" in About) is a plain
  link back to the front page (`NEXT_PUBLIC_HOME_URL`).
- **The search knows the other maps** (`findWorlds` in `map/other-worlds.ts`): a query that
  names another world, in any of the interface's languages and typed loosely ("Winterfell",
  "Invernalia", "kingslanding", "dall"), adds "Open the Winterfell map" to the results, in that
  world's colours, ranked among the places by how well its name matches (a whole name comes
  before places that only start with the query). Choosing it leaves for that world's own page.
  So the map of Westeros leads to the detailed Winterfell and King's Landing, and they back to
  it; any map leads to any city by its name. At most two, from three letters; never the map
  it is on. Analytics hook: `explore_more`, as the banner.
- **The invitation to the other places** (`components/map/explore-banner.tsx`): a small sign
  under the search box, "13 more cities and worlds to explore", linking to the front page's
  list (`placesUrl` in `lib/explore.ts`: `/#cities`). Most visitors land on one map and never
  see that there are others. It is **always there**, for everyone: it goes up with the map's
  other signs and cannot be put away. The one moment it is not drawn is while the search box
  is in use (a `:has()` rule in `globals.css`), because the results open over that spot. Its
  little skyline is lit in four other worlds' colours. Analytics hook: `explore_more`.
- **Contact.** `CONTACT_EMAIL` in `site.ts` is the one place the project's address lives: the
  front page's footer shows it (a `mailto:` in a localized sentence), and About in every map has
  a quiet "Contact" link.
- **The terms of service and the privacy policy** (`/terms/`, `/privacy/`): see below. Every
  footer links them (`LegalLinks`), and so do About in every map and the cookie question.
- **Fictional worlds** (`fictional: true` on the `World`: Winterfell, King's Landing, Westeros) are places
  from a story, on a layout invented for the map. The flag does three things: the corner readout
  shows only the zoom (`viewReadout` in `lib/readout.ts`: the coordinates mean nothing) and says
  "fan-made" in the visitor's language instead of crediting map data; About sets the world's
  notes apart as a disclaimer (unofficial, invented layout, not affiliated with the author or
  the series — `worlds.test.ts` checks every fictional world says so in every language and
  never claims open data); and the front page includes them in the "Imagined places" filter.
  They are worlds like any other for everything else (share links, search,
  donations), and the donate picker never offers them as cities to fund.
- The GTA-inspired fictional worlds are `tinygtaiii`, `tinyvicecity`, `tinysanandreas`,
  `tinygtaiv` and `tinygtav`. Their entries use the shared localized copy in `worlds/gta.ts`
  and still cards from the pipeline.
- **Long wordmarks.** `tinykingslanding` is sixteen letters where an airport code makes seven:
  `Wordmark` sets a name longer than ten letters smaller in proportion (`wordmarkScale` in
  `lib/wordmark.ts`), so the search sign, the cards and the splash need no special case.

## Words: languages and worlds

- **The language follows the visitor, at run time.** `resolveLocale` (`i18n/locale.ts`) takes the
  first of `navigator.languages` we speak, by primary subtag (`pt-PT` → `pt-BR`, `es-MX` →
  `es-ES`), else English; the settings panel can override it (`prefs.lang`, default `"auto"`).
- **`useI18n()`** (`hooks/use-i18n.ts`) gives components `{ locale, t, copy }`: `t` is the
  dictionary, `copy` the world's own words in that language. It is a `useSyncExternalStore` whose
  server snapshot is the site's **home language** (`homeLocale`: pt-BR for tinyrao, es-ES
  for tinyfte and tinyvlc, en-US for the others), so the static HTML hydrates cleanly
  and then switches. Code outside React
  (errors thrown while loading) uses `activeStrings()`.
- **No hard-coded UI strings in components**: every visible string and aria-label comes from `t`
  (language) or `copy` (city). `Strings` in `types.ts` is the contract, so a key missing from one
  dictionary is a type error; the tests compare keys and placeholders across languages.
- **`src/worlds/<id>.ts`** holds what belongs to a city: wordmark, `homeLocale`, accent, credit
  line, search shorthand, and `copy` — per language: title, description, About text, card text,
  search placeholder, what its outlines are called (`hoodLines`: "Neighbourhood lines" in New
  York, "Subsetores" in Ribeirão Preto) and what a `borough` result is called there ("Borough" /
  "Region"). Every world has its copy in every language.
- **What stays in the home language:** everything baked into the HTML (`<title>`, description,
  Open Graph, `<html lang>`), because crawlers and link previews do not run the page. Once
  running, `useDocumentLanguage` sets `<html lang>` and the title (it re-applies the title when
  the framework writes the baked one back). The manifest's attribution lines and its validation
  messages come as they are: in the language of the data.
- **Search rules** (`map/search-rules.ts`) belong to the **world**, not the interface: they
  follow the language of the map's names. `EN_RULES` turns ordinals and number words into digits;
  `PT_RULES` makes every way of writing a number find the others ("9 de julho", "nove de julho";
  "15", "quinze", "XV"). `ES_RULES` does the same for Spanish and, because Valencia's map names
  its streets in Valencian, makes each language's word find the other's ("calle" ↔ "carrer",
  "plaza del ayuntamiento" → "Plaça de l'Ajuntament", "9 de octubre" → "Nou d'Octubre"); its
  `elision` keeps "d'" and "l'" as words of their own, so the word after the apostrophe can be
  found. A world adds its own shorthand on top (`tinyvlc`: "ruzafa" ↔ "Russafa", "malvarrosa").
  An alternate written `=word` only matches a whole word. Names and queries are always compared
  unaccented.
- **One row per place.** Overture's points of interest (rank 34 in `places.json`, `PIN_RANK`)
  include pins people dropped under a famous name, kilometres off: Orlando has the Magic
  Kingdom four times, "Epcot" downtown. `createSearchIndex` folds them: among landmarks,
  places and museums, an entry with the same name as a better-ranked one is a copy of it when
  it is a pin, or stands within a kilometre of it (the curated entry and the building of the same
  name). A copy that matched gives way to the entry it copies, which takes its place in the
  list; a copy of something the query did not find is left out. Parks, streets, stations and
  areas are never folded: they share names across a city.
- **The city's own words** (`home` in a world's rules: "orlando", "fl", "florida", "usa") are
  what people add after a place's name. At the end of a query they are also read past, a tier
  below what was typed ("Magic Kingdom Orlando FL" finds the Magic Kingdom, "Orlando Magic"
  still finds the arena first), and at the end of a name they do not make it another place
  ("Magic Kingdom Orlando Fl" is a copy of the Magic Kingdom). Only at the end: "New York
  Public Library" and "La Brea" keep their words. The fictional worlds have none.
- **Accent.** `--taxi` / `--taxi-ink` are set on `<html>` from the site's `accent` (taxi yellow for
  tinynyc and the front page, `#ff7a3d` for tinyrao, `#3ccfc0` for tinyorl, `#b9a2ff` for tinyfte,
  `#ffa62b` for tinyvlc, `#ff4fa3` for tinylas, `#55aaff` for tinylax, `#6ee05a` for tinydal,
  `#a56bff` for tinycvg, `#ffd447` for tinypit, `#5b7cfa` for tinyphl, `#ff6b57` for tinycos, `#45d993` for tinytkf, `#a9c7e8` for tinywinterfell, `#ea5257` for tinykingslanding, `#d9b45a` for
  tinywesteros); the engine and the minimap read the world's value for canvas drawing. Don't
  write the yellow as a literal. `worlds.test.ts` checks the contrast of each pair against its
  ink and against the signs in both themes, which is why King's Landing's red is a shade lighter
  than a flag red.
- A world may ship an empty `hoods.json`: the settings row, the `B` key and the help line then
  disappear.

## Donations

Optional, and never in the way: with nothing configured there is no heart, no dialog, no section.

- **Payment links** (`NEXT_PUBLIC_DONATE_URL`, `_PT`, `_ES`): hosted checkouts where the donor
  sets the amount and may name a city. `paymentLinkFor(locale, siteId)` picks the visitor's
  language (falling back to the default link) and appends `client_reference_id=<site id>` and
  `locale=en|pt-BR|es`. Opens in a new tab.
- **The API** (`NEXT_PUBLIC_API_URL`, `tinyworlds-api`): `cityMilestones` lists the cities being
  funded (each is built when its bar is full) and `createDonationCheckout` opens a checkout for
  `{ city, amountCents, world, locale, returnUrl }`: the city is one being funded, any other
  (≤ 60 chars) or none; `amountCents` is what was chosen here (US$1 to US$10,000, cents and
  all). The checkout returns to `returnUrl?donated=1|0`; `useDonationReturn` thanks the donor
  and removes the marker.
- **The donate sign** (`components/donate/donate-dialog.tsx`), with the API:
  - `city-picker.tsx`: a searchable combobox (Popover + cmdk `Command`, filtering done by
    `pickerOptions`, not by cmdk). It offers "no city in particular" (the default), the cities
    being funded with their sums, and the rest of `lib/city-catalogue.ts` with the country in
    the visitor's language. A city is offered once; a built one (by the API's word, or because
    it is one of `WORLDS`) never. A search that finds nothing offers what was typed as a new
    city; "Other city…" turns the control into a text field. The catalogue's `alt` spellings
    ("Londres", "Lisboa") only help the search: what is sent is the English `name`, so one city
    does not collect under two names.
  - `amount-picker.tsx`: chips for US$5/10/25/50/100 and a field for any other amount, read
    by `parseAmountCents`: a separator followed by one or two digits at the end is the decimal
    point in every language ("7.50", "7,5"), otherwise "." and "," group thousands, except that
    in English "." is always the point; rounded to the cent. Nothing typed is ever quietly
    changed into another sum: outside US$1 to US$10,000 the field is marked, a line says the
    limits and Donate waits. The button and the preview write the amount with `formatAmount`
    ("Donate $7.50"); totals elsewhere keep `formatUsd`'s whole dollars.
  - `funding-preview.tsx`: the chosen city's bar with the donation about to be made added to
    it in stripes (`previewBar`), and what that means: it fills the bar, or lands above the
    goal. With no city chosen there is no bar, only a line.
  - `join-block.tsx`: "Put my name on {city}", under the amount chips (API mode, a city chosen
    only). The switch starts off; on, a name field (40 code points, counter) appears and Donate
    stays disabled until `cleanName` finds something. The checkout sends
    `benefactorName: on ? cleanName(name) : null`.
  - It says, in every language: cities with the most funding are built first, and what is given
    beyond a city's goal pays for the servers and keeps the project improving.
- **"Build the next city"** (`components/donate/build-next.tsx`, `rankCities`): the front
  page's ranking, and a short form of it on "Your cities". Visitors can drag, swipe or page
  through each group, search by name or alternate spelling, or open the donation picker
  with “Name a city”. The funding steps and new-city signup follow the list.
  - **Built**: cities that reached their goal and are on the map. This first row scrolls
    back and forth while visible, with pause/play controls. Searching, hover, focus, and
    reduced motion hold it still. Each card explains how public gifts earn lasting recognition.
  - **Funded** (`FUNDED` and `BUILDING`), as before.
  - **Being funded**, most funded first and, among equals, the most people waiting for it
    (`waiting`: "Tell me" is the free vote). A search keeps the original funding rank.
    **Only a city with money has a number**: a place among cities at nothing would mean nothing.
    A city nobody has given to shows its goal ("$30 goal"), not "$0 of $30"; while
    nobody has given to any, a line says the order is how many are waiting (when some are) and
    that the first donation puts its city at the top.
- **A city's card** shows its bar as **its foundation, a stone per dollar** (`StoneWall`,
  `cityStones` in `lib/stones.ts`: `ceil(goal / 100)` stones, `floor(raised / 100)` laid, all
  of them once the goal is reached; fifteen to a row, the first and last marked like the
  benefactors' sign's; one plain bar above 60 stones). Under it: "10 of 30 stones laid ·
  1 donation", the status of a funded city, or "The First Stone is still unclaimed". **Every
  action carries its word**: Donate (opens `<DonateDialog city>`) and, once someone has given,
  Benefactors. With no list (no API, or it failed) the section is one sentence and a Donate
  button. `leading()` is the funded then the best funded, never a built city: what the short
  forms of the ranking show.
- **The API must never block a donation.** List or checkout failing, or taking over 5 s, drops
  the sign back to the payment link (`donateMode` in `lib/donate.ts` is the whole rule), where
  the amount and the city are set on the checkout page instead.
- `lib/donate-api.ts` (Apollo Client 4, core API, no provider) is only ever imported dynamically
  (the checkout button), so Apollo is not in the bundle a page starts with. The list of cities
  (`useMilestones`, `lib/milestones.ts`) is a plain `fetch`: the front page shows it at once.
- The heart in the tool column, the link in About and the front page's ranking all open the
  same sign.
- **What the page analytics hear** (`lib/site-events.ts`): `donate_open`, `donate_checkout`,
  `donate_cancelled`, `donate_complete` (the conversion, with `value` in US$ and `currency`),
  `explore_more`, `quiz_start` and `walk_start` (a street walk opened), each with `world` (and
  `city`, `amount` when there are). `siteEvent()` pushes
  every one to Tag Manager's `dataLayer`, where the container sends it on to Google Analytics.
  Rybbit hears the clicks from declarative hooks on the buttons (`data-rybbit-event` with
  `data-rybbit-prop-world`, `-city`, `-amount`), so `siteEvent(…, { rybbit: true })` is only for
  what no click marks: the two returns from the checkout, and `walk_start` (said once the walk
  has opened: the person's button is pressed for drags, taps and drops that find no street). What the donor chose rides to the
  checkout and back in session storage (`tinyworlds.checkout`); only an API checkout returns
  here, so a payment-link donation is not a `donate_complete` (the API still knows it from
  Stripe). Every message carries all its keys, `undefined` when absent, because the data layer
  keeps the last value of a key it is not told again.
- Never put a real payment link, key or API host in the repository: they come from the
  environment at build time.

## The donation funnel and the admin pages

With `NEXT_PUBLIC_API_URL` set, the site tells the API which steps towards a donation each
visit reached; `tinyworlds-api/CLAUDE.md` has the whole picture.

- **A visit** (`lib/funnel.ts`) is one tab's stay on the site: a UUID made here
  (`crypto.randomUUID`) and kept in the tab's `sessionStorage` (`tinyworlds.visit`), shared by
  the front page and every world because they are one origin. No cookie, nothing kept between
  visits, and no visit at all where storage is blocked.
- **What a page reports**, through `trackStep(step, site.id, locale)`: `VISIT` when it opens
  (`useFunnelVisit`, in the map and on the front page; this is also what each city's visits are
  counted from), `DONATE_OPENED` when the donate sign opens, `CHECKOUT_CANCELLED` when the
  checkout sends the donor back with `?donated=0`, and `CHECKOUT_STARTED` only for the plain
  payment link: with the API, the checkout carries the visit (`checkoutInput(…, currentVisit())`)
  and the API notes the step itself.
- **It never costs a visitor anything.** A plain `fetch` with `keepalive` (not Apollo: the map
  does not download Apollo to say it was opened), never awaited, every failure swallowed, each
  step said once per page.
- **An open map says it is still there** (`usePresence`, in the map only): `trackPresence`
  every 30 s while the page is in view (`everyWhileShown` in `lib/visits.ts`: nothing while it
  is hidden, once on coming back if a beat was missed), for the same visit and with the same
  exceptions as the steps. That keeps the visit's `last_seen_at` fresh: what "exploring now"
  counts, and how long a visit stayed.
- **Not counted:** a browser where an admin is signed in (their own visits would only blur the
  numbers) and one driven by a program (`navigator.webdriver`).
- **The admin pages** are `src/app/admin/page.home.tsx`: a route of the front page's build
  only (`/admin/`; a world's build answers 404 there), `noindex`, and linked from nowhere
  except the front page's footer **when an admin is signed in**. To anyone else it is a sign-in
  form: an address, a button, then the link in the mail (`/admin/#token=…`) or the 6-digit code that came with it, typed on the page (`SignIn`, shared with the donor page; a spam-folder warning and a 60 s "send again"). `AdminApp` takes the
  token out of the address at once and trades it for a session (`lib/sign-in-api.ts`, REST), kept
  in `localStorage` (`tinyworlds.admin`; `hooks/use-admin-session.ts` is its store) and sent as
  `Authorization: Bearer …`. A session the API no longer knows signs the page out.
- **The report** (`components/admin/funnel-report.tsx`, numbers from `donationFunnel`): the
  four steps, each bar the share of the step before that went on; the maps ranked by visits,
  with the front page set apart; visits per day, days counted in the admin's own time zone,
  with a table behind it; the latest donations. One period for everything (7, 30, 90 days,
  12 months: whole local days, `rangeOf`). One colour marks everything (`--taxi`), bars are
  thin, and every figure a bar stands for is written beside it or in the table.
- **"Waiting to hear"** (`components/admin/list-counts.tsx`, `listCounts` through
  `fetchListCounts`, parsed by `parseListCounts`): a table under the names, a row per city
  (most waited for first) and a "New cities" row. Counts only, never an address; it loads on
  its own, and a failed load says so (with a retry) rather than showing a table that claims
  nobody waits.
- There is nothing secret in the page itself: the numbers come from the API, which gives them
  to signed-in admins alone. Who the admins are is the API's `ADMIN_EMAILS`.

## Benefactors

Optional like the rest of the donations: everything here needs `NEXT_PUBLIC_API_URL`.

- **Where the sign opens.** `BenefactorsSign` (a city's founders, benefactors and stone grid, from
  `cityBenefactors`) opens from the front page (a world's card, a city's card in the ranking),
  from "Your cities" and from the map's corner plaque. About embeds `BenefactorsPanel` for a
  real city the API knows. The
  panel is mounted only while open, so each opening fetches afresh. A card offers it only for
  worlds the API lists a city for.
- **Map plaque.** `MapBenefactors` reads the live public city data once the map is available.
  Above the credits it cycles through the publicly named donors in Hall of Fame order, showing
  one name and its links at a time. The name opens the city's sign. Visitors can pause or advance
  the carousel. It stands still on hover, keyboard focus, and under reduced motion. The
  invitation opens Donate with the city already chosen, including on a map with no public names.
  The public-name switch explains how a donation earns a spot on the map. The plaque appears on
  real maps whose API city is built.
- **Giving to a built city.** The map's invitation and the benefactors' sign open Donate with the
  city chosen. The picker lists cities still being funded.
- **The join block** (`components/donate/join-block.tsx`) is "Put my name on {city}": off by
  default, a name field (40 code points, `cleanName`) when on, and Donate disabled until a name
  is left, saying why in a hint under the field (`donate.join.needsName`, tied to the field and the button with `aria-describedby`). The checkout carries `benefactorName`, null when off. The email's existing name is kept.
- **Badges are SVG pixel maps** (`benefactors/pixel-art.ts`: one character per pixel, a palette
  with fixed colours; `pixel-badge.tsx` draws one `<rect>` per pixel at a whole-number scale), so
  they stay crisp at any size and need no image files. Founding, first stone and keystone.
  Titles and the founder label are in the i18n dictionaries. Mails cannot draw SVG: they show
  PNGs made from the same maps (`public/email/`).
- **"Your cities"** (`/me/`, below) is where a donor sees their own badges, their own stones
  in each city's foundation and the listing switch; **`/admin/`** can hide a name (`components/admin/names.tsx`: `benefactorNames`,
  `setNameHidden`; it acts at once, since it is reversible, and is loaded apart from the funnel).
- **A benefactor's links** (`benefactors/benefactor-link.tsx`, `lib/links.ts`): up to three
  pages a named donor points to, each with what the API read of it (title, description, the
  site's icon, the page's picture). The picture fits its frame at its original proportions,
  and the image, title and host share one link. The home strip and city's sign use small previews.
  The side columns and Hall of Fame have room for the larger preview card. Links never show
  on an unnamed row (the parsers drop them there, whatever the answer says). A link opens in
  a new tab and is a **dofollow link**, `rel="dofollow noopener"` (`LINK_REL`, in
  `lib/links.ts`): never `nofollow`, `sponsored` or `ugc`, because the benefactors are told
  that search engines follow their links. Search engines read nothing into `dofollow` itself
  (a link without `nofollow` is followed): it is written out so the promise shows in the
  page's source. Do not add one of the others without changing what the mail and the hall of
  fame say. Icons sit on a
  white tile, since many are dark marks drawn for a light browser tab. **Nothing is loaded
  from a linked site**: `icon` and `image` are paths on the API (`/api/link-images/<id>`),
  `assetUrl` puts the API's origin (`apiOrigin`: `NEXT_PUBLIC_API_URL` may be a path) in
  front and refuses anything that is not such a path, and a link whose address is not https
  is not shown at all. The picture is there only when the API sends it (the donor has given
  US$10 in all). On `/admin/`, each name comes with its links, pictures and all, and a second
  switch hides the links alone (`setLinksHidden`).

## The terms of service and the privacy policy (`/terms/`, `/privacy/`)

Two routes of the front page's build (`app/terms/page.home.tsx`, `app/privacy/page.home.tsx`),
for everyone, search engines included, each with its own title, description and canonical
address (`legal/metadata.ts`). `TERMS_URL` and `PRIVACY_URL` (`site.ts`) address them from
either build, like `HALL_URL`.

- **The texts are not in the dictionaries.** They are long, and every map downloads the
  dictionaries: `legal/terms.ts` and `legal/privacy.ts` hold them in the three languages, and
  each page hands its own to `LegalPage` as props, so a page's script carries one text and no
  map carries either. Only the links' words and the page's frame are in `t.legal`. A page's
  heading is the same as its link's words (a test checks).
- **Shape.** A text (`LegalDoc`) is a title, a description, a few lines that sum it up ("In
  short"), then sections with a fixed `id` each (the anchor, the same in every language:
  `/privacy/#donating`), each of paragraphs and lists; a list's point may set a few words
  apart (`{ term, text }`). Links are written `[words](target)`, a target being one of
  `LINK_TARGETS` (`legal/parts.ts`: this site's pages, the cookie settings, the licences and
  Stripe's and Google's policies), and `{email}` is `CONTACT_EMAIL`. `legal.test.ts` checks
  that every language has the same sections, blocks and points with the same links in the
  same places, and that nothing is left unmade.
- **The page** (`components/legal/legal-page.tsx`): the wordmark home, the title and "Last
  updated" on the fog (`LEGAL_UPDATED`, `legal/updated.ts`, written in the visitor's
  language), the text on one long sign with "In short" first and the sections numbered in
  Tiny5, the list of sections down the side from `lg` (sticky), and a footer. It asks nothing
  of the API.
- **The privacy policy says what the code does**: the visit and its steps, the presence beat,
  the quiz's answers, Rybbit and Google Analytics behind the cookie question, what the
  browser keeps, what a donation, a donor, a link and a sign-in store, and where it goes.
  **Change it with any change to what the site or the API collects, keeps or sends
  elsewhere** (the lists' addresses and mails, and the join kept in `localStorage` while a
  sign-in link is on its way, are covered in `/privacy/#lists`), move `LEGAL_UPDATED`, and tell donors by email when the change matters to
  them (both texts promise this). The commitments in the terms (refunds within 30 days, a
  city that cannot be built offered elsewhere or refunded) are the owner's to change, not
  the code's.

## The hall of fame (`/hall-of-fame/`)

Two routes of the front page's build (`page.home.tsx`, like `/me/` and `/admin/`), for
everyone, search engines included: no `noindex`, each with its own title, description and
canonical address.

- **`/hall-of-fame/`** (`components/hall/hall-of-fame.tsx`): the title, then three figures on
  a sign with the gold bar (`HallFigures`, `hallTotals`: everything given to the cities,
  everyone on the wall, the cities built with their gifts); "Built by benefactors", a gallery
  of the cities their benefactors brought to the map (`BuiltCityCard`: the city's picture,
  name, plaque and first names; the card leads to its hall, "Explore" over it to the map);
  "Our Benefactors", everyone on the wall as cards, ranked by total donated
  (`PersonCard`: place, name, sum, the cities with links to their own halls and the founding
  badges earned in each, and the benefactor's links with pictures); then "More cities", a tile
  for every other city someone gave to (`CityTile`: how many are in its hall, its funding
  progress, and the first names). `hallCities` gives each city its people (the API's count when it says, else
  the wall's entries) and its `broughtBy`. Last, "Fund a city" and what the links are.
- **`/hall-of-fame/<slug>/`** (`components/hall/city-hall.tsx`): a built city's picture
  (beside the words on a wide screen, kept to its right side so the frame does not cut
  through its wordmark: `MovingPicture`'s `focus`, above them on a narrow one), for a city its
  benefactors brought their plaque in place of "raised of goal", the city's foundation (the
  sign's `StoneGrid` and legend), "Become a benefactor" and "Explore" for a built one, then
  one leaderboard for its founders and later benefactors, ranked together by total donated.
  A founder's card also shows their founding badges and how many stones they laid.
- **Ranked cards read across each row** (`LEADERBOARD`, one to three columns). Achievement
  descriptions are available on hover, keyboard focus, or tap in each supported language.
- **The pages are baked** (`lib/hall-build.ts`): each is an async page that asks the API when
  the build runs (`hallAtBuild`, `cityAtBuild`; `buildEndpoint`: `NEXT_PUBLIC_API_URL`, on
  `NEXT_PUBLIC_SITE_URL` when it is a path) and hands what it got to its client component as
  `initial`, so the names and the links are in the HTML for anything that reads a page
  without running it. Asked afresh by every build, never kept from the last. Once open, the
  page asks again (`fetchHall`, `fetchCityHall`, plain `fetch`) and shows what is true now;
  when the API is away, what was baked stays. **The build never fails for it**: no API, or
  one that does not answer, is a page with nothing baked in. `deploy.sh release
--fresh-home` (the daily run) builds the front page again so that what is baked is a day
  old at most.
- **Which cities have a page**: `generateStaticParams` makes one for every city the API
  lists whose slug is plain (a-z, 0-9, "-"); with no API to ask it still makes one
  (`new-york`), so the route exists. A city with another kind of slug (a name in another
  script), or named since the build, has none: `hallCityUrl` (`site.ts`) addresses the first
  as `/hall-of-fame/?city=<slug>` and the web server redirects the second there
  (`deploy/nginx.conf`); `HallOfFame`, asked for a city that way (`cityAsked`), is that
  city's hall.
- **Where it is linked from**: the front page's links across the top and over its
  benefactors, a city's benefactors sign ("{city}'s Hall of Fame", from a map too:
  `HALL_URL`), and the mail that tells donors they are in it.
- `HallFrame` is what both pages stand in: the wordmark home, "Your cities", the language,
  title and theme, the visit, and the donate sign.

## The waiting lists (front page, `/me/`, `/lists/leave/`)

Anyone may ask to hear when a city is built, or when any new one is (root `CLAUDE.md`, the
lists' bullet). Only with an API (`withApi`); `lib/lists.ts` is the pure part, `lib/lists-api.ts`
(Apollo, lazy) the calls, `useLists` (`hooks/use-lists.ts`) the donor's lists.

- **On the front page**: each city being funded (`CityFundCard`) has a
  **"Tell me"** button (`TellMeButton`; "You'll be told"
  once on the list, and pressing it leaves: its label for screen readers starts with those
  words, `leaveAria`; a donor of the city is told without a list, and the button says so)
  and shows **"N waiting"** (`waiting` of `cityMilestones`). Below the funding rows is
  **"Tell me when new cities are built"** (`NewCitiesButton`).
- **The join sign** (`JoinSign`): a signed-in donor joins at once; anyone else is asked for an
  address and confirms it with the sign-in link or code (`SignIn purpose="donor"`, the list
  carried in `magic-link`'s `list`, so the link joins server side wherever it is opened).
  Its body says what the list sends (`joinWords(…).body`: one mail for a city, one per new
  city for new cities). When the sign opens, `savePendingJoin` keeps which list, and when, in
  localStorage (`tinyworlds.join`); closed before a link was asked for that list
  (`pendingKeptOnClose`), it forgets it (`dropPendingJoin`), so a link asked for on another
  device never joins a list this browser only looked at.
- **The front page opened from the link** (`hooks/use-join-return.ts`): the token leaves the
  address, `verifyLink` trades it, and `takePendingJoin` (ignored after an hour) reads the
  join waiting here. `joinReturnOf` says what shows: with a join waiting, the sign on that
  list, on its last step when the link signed the visitor in, else asking again with why (the
  `notice`, `linkNoticeOf`: expired or used, too many tries, no answer), a new link one press
  away; with none (the link was opened on another device, and the API joined the list
  itself), a toast: "You're signed in. Your lists are on Your cities." (never a promise of a
  welcome mail: that goes once per person, only on a join), with a way to Your cities, and
  the buttons show the lists; or, when the link failed, why.
- **"Your lists"** on `/me/` and **`/lists/leave/`**: below.
- **The admins' counts**: "The donation funnel and the admin pages" above.

## "Your cities" (`/me/`)

The donor's own page, `src/app/me/page.home.tsx`: front page's build only, `noindex`, like
`/admin/`. `MeApp` mirrors `AdminApp` (token out of the hash, `verifyLink(token, "donor")`,
session in `donorStore`, "unauthorized" → back to sign-in with the `ended` notice) and shows
`SignIn purpose="donor"` to anyone else, as it always did. Signed in, the page is `MePage`
(`components/me/me-page.tsx`), as wide as the front page, and **it always has somewhere to go**:

- **The giving** (`YourCities`, from `useGiving`: `myGiving` through `lib/benefactors-api.ts`, a
  per-session Apollo client, `fetchGiving` / `setListing` / `setDisplayName`).
  - _Nothing given_ (`cities.length === 0`; gifts to the project alone count as this, with the
    project line): "No stones laid yet", what will stand here, and the three badges as things
    to earn (`BadgesToEarn`), dimmed, each with how.
  - _A donor_: three figures (cities, stones laid, given: `givingSummary`), then a card per
    city: a thumbnail of its share card once it is built, its badges, the meta line (given,
    stones, to go or status), **its foundation with the donor's own stones lit** among the
    others' (`StoneWall` with `mine`; a legend when both kinds are there; no wall for a city
    where they laid none, having given once it was funded), "Give again" unless it is built,
    the listing switch and the explore link. Turning a listing on with no name opens
    `NameEditor` first. Then the project line.
- **Under it, for a donor: "Your links"** (`YourLinks`, from the `myLinks` asked with the
  giving; `giving.links`, null if the API said nothing of them). A field takes an address as
  people type it ("yoursite.com"); `cleanLinkUrl` (the API's rule, mirrored) and the links
  already there are checked before anything is sent, then `addLink` has the API read the page
  ("Reading the page…", a few seconds) and the link appears with what was found. Each link
  has "Read again" (`refreshLink`; a page that does not answer leaves it as it was, and says
  so) and "Remove". The section says what shows: that links go where the name goes (when the
  donor is named nowhere, `namedSomewhere`), that an admin hid them, and whether their
  pictures show ("Give $4 more and your links show their pictures too", `centsToPictures`;
  until then a link's picture is dimmed here, with "Shown from $10 given").
- **Beside it** (from `lg`; under it below): "Build the next city" in short (`BuildNextShort`:
  the funded and the best funded as stone cards, four in two columns for someone who has not
  given, two in one for a donor, and a link to the whole ranking on the front page,
  `RANKING_PATH`), and for a donor **their badges** (`YourBadges`: `earnedBadges`, each lit
  where earned and saying where, `earnedWhere`: a city, two, or "3 cities").
- **Under both**: "Keep exploring" (`KeepExploring`): the eight most visited worlds, cities and
  imagined places together, as `SmallWorldCard`s, and a link to all of them (`CITIES_PATH`).
- The page owns the donate sign and the benefactors' sign (one at a time, as the front page
  does) and calls `useDonationReturn`: a checkout started here comes back here.
- **"Your lists"** (`me/your-lists.tsx`, above "Your links"): the cities the donor waits to hear
  about (with the ranking's words) and "New cities", each with Leave; with none, the "new cities"
  button. Nothing shows until `useLists().lists` is known. The "Build the next city" cards get
  "Tell me" too; being signed in, the page needs no join sign.
- **`/lists/leave/`** (`app/lists/leave/page.home.tsx`, `lists/leave-page.tsx`, noindex, the
  front page's build only): a mail's leave link, `#t=<token>`. The token is read once and taken
  out of the address at once (`replaceUrl`), `leaveWithToken` leaves, and `leaveState` says
  whether it did (`left`, `left-all`, `bad` for a token that is not ours, `failed` for an API
  that did not answer, which can be retried). "Leave all lists" and "Join again" (the join sign
  for new cities, `RANKING_PATH` for a city) follow.

Linked from the front page's header, About in every map (`ME_URL`) and the thank-you toast;
links show only with an API.

## The engine (`src/map/engine.ts`)

`MapEngine` is a plain class that owns two canvases and the view. React never re-renders per
frame: components call methods and subscribe with `engine.on("view" | "settle" | "drawn" | "hood", fn)`.
`requestAnimationFrame` only runs while something is moving, fading or animated.

- **Tiles canvas** (`.map-tiles`): the pixel-art tiles, then _scene layers_. Sits under the
  tilt-shift blur and the time-of-day grade.
- **Marks canvas** (`.map-marks`): neighbourhood lines, name plates, the building spotlight, the
  search pin. Above the blur, always sharp.
- View = centre in map px + `scale` (CSS px per map px). `scale ≥ 1` draws level 0 with smoothing
  off (chunky pixels, up to `manifest.maxScale`); below 1 it draws level
  `floor(log2(1 / (scale · min(dpr, 2))))` smoothed.
- Loading: nearest to the centre first, 16 at once (6 where the browser reports a slow or metered
  link: `loadsAtOnce`, `src/map/tiles.ts`; over HTTP/2 the round trip is the limit, not the count),
  stale downloads aborted, LRU cache sized to the screen, 180 ms fade-in. While a tile loads its
  children or a coarser ancestor stand in; the coarsest level is preloaded and pinned.
- The first view's tiles come before the indexes: `places.json`, `hoods.json` and `sights.json`
  wait for the engine's `drawn` (every tile of the first view in, or failed), 3 s at the most
  (`afterTiles`, `src/map/after-tiles.ts`). Opening the search box asks for the places at once.

- **A CDN, when the build names one** (`NEXT_PUBLIC_DATA_CDN`): every download of the data goes
  through `fetchData` (`src/map/cdn.ts`; never a plain `fetch`), which asks it for what carries a
  `?v=` and the site for the rest (the manifests) and for whatever the CDN fails to give. Addresses
  in the code stay the site's own (`dataUrl`). The minimap's picture, an `<img>`, is always the
  site's. The privacy policy names the CDN in such a build (`legal/cdn.ts`).

Sprites ("life on the map") go in a scene layer. The context arrives in **map space** (1 unit =
1 native map px, smoothing off), so a sprite drawn at a projected point lines up with the tiles at
every zoom:

```ts
const off = engine.addSceneLayer((ctx, view, timeMs) => {
  const p = engine.projection.toMap(lon, lat); // cull with view.left/top/right/bottom
  ctx.drawImage(sprite, Math.round(p.x - 8), Math.round(p.y - 12));
});
engine.setLife(false); // the settings switch: layers stop being called
```

`src/map/life.ts` is the one scene layer so far, driven by `data/life.json`: ferries sailing its
`ferries` routes (there and back, with a wake) and its optional `flights`:

```ts
flights?: {
  kind: "helicopter" | "plane";
  path: number[];   // flat [lon, lat, altMetres, ...]
  loop: boolean;    // true: closed circuit, forever. false: start → end, hidden for `pause`, again
  speed?: number;   // ground m/s; default 60 (helicopter), 75 (plane)
  pause?: number;   // seconds; default 20
}[]
```

A flight is drawn `alt · geo.kz` px above its ground point, its shadow on the ground `rise / 1.05`
px to the right, and altitude is interpolated along the path, so a plane can come down onto a
runway. It only animates things that are never hidden behind a building, because the viewer has
no depth information: no cars.

Layers are called every frame while life is on; with `prefers-reduced-motion` they are called
once per redraw with `timeMs = 0`. A layer added with `{ always: true }` is a sign, not life (the
ways lit under the street walk's carried person, `map/walker.ts`): it is drawn with life off too,
whenever the map is redrawn. `setPaused(true)` stops all drawing while something covers the whole
map (the street walk): the view can still be moved, and `setPaused(false)` draws it again. The
live engine is also on `window.tinyworld` for the console.

### The building spotlight (`map/sights.ts`, `map/sight-state.ts`, `components/map/sight-sign.tsx`)

In a world with `sights: true` (New York, Dallas, Cincinnati, Pittsburgh, Philadelphia, Colorado Springs, Truckee, Austin, San Francisco, Milwaukee, Bethlehem), a building found in the search
lights up under the mouse: the rest of the map dims (`rgba(12, 14, 16, 0.58)` over the marks canvas, the building's
outline cut out), a 2 px line of the accent runs round it, and a sign beside its top says what
it is (type · context line, name), the opening of its Wikipedia article and "Read on Wikipedia".

- **Data.** `sights.json` (outlines in map px) is asked for once the first view is drawn (or after
  3 s), never before; `sights.<locale>.json` the first time a building lights up, and again
  when the language changes. A world without `sights` never asks; a missing file is no spotlight
  and no error (`loadSights`, `loadSightTexts`: a 404 is "none").
- **Hit-testing** (`sightAt`): the outline holding the pointer, even-odd; of two, the one whose
  footprint stands nearer the viewer (`front`). Throttled to a frame, like the neighbourhood
  hover, which it beats where both apply. The cursor is a pointer over a sight (`over-sight`).
- **No flicker.** Crossing the street between two towers does not flash the whole map: a sight
  stays lit for `HOLD_MS` (150 ms) after the pointer leaves it for open ground, another sight
  takes over at once, and the spotlight fades in over 120 ms when it comes on from nothing (not
  under `prefers-reduced-motion`). The mouse leaving the map lets go at once.
- **Pinning** (`sight-state.ts`, pure): a click (or a tap: a finger has no hover) pins the
  building, so the sign takes the pointer and its link can be reached; a click elsewhere, the
  sign's close button or Esc lets it go; a second click on it too. Double-tap zoom is unchanged.
  The pinned sign is a labelled group, not a dialog, so the map's keys keep working.
- **The whole building.** The tiles are flat, so a lower tower in front still hides the lit one;
  each sight's picture (`sprite` in `sights.json`: the pipeline draws it alone, nothing in front)
  goes over the tiles on the tiles canvas, under the dim's cut-out, placed and smoothed exactly
  like a tile so it lines up and takes the blur and the lighting of the map. It is fetched the
  first time the sight lights up (`fileUrl`), fades in with the spotlight (or as it arrives),
  and the last few stay, up to `PICTURE_BUDGET` px (`picturesToDrop`). A sight without one, or
  whose picture fails, lights up as before.
- **Out of view, out of the spotlight.** Once the view leaves a lit building wholly behind (a
  drag, the wheel, the keys, a flight from the search or the minimap), it lets go, pinned or
  hovered (`keepInView`, checked each frame against the outline's box, `sightInView`): the map
  is never left dimmed with nothing lit on screen, and its sign goes with it.
- **The sign** (`SightSign`) is placed through a ref on every `view` event (`placeSign`: right of
  the anchor, or left where there is no room; out of the way of the map's own signs at the top,
  the search, the banner and the tools, by moving left of a column or below a sign that spans
  the screen; always whole on screen); `signContent` builds what it says. A finger's tap also
  ends any hover a mouse left behind (`tap`), and a mouse leaving the map always ends its own. The article's text carries its own `lang` (English stands in where the visitor's
  language has none). About credits Wikipedia (CC BY-SA 4.0) in the visitor's language.
- The outline is the whole building, so a lower one standing in front of it lights up where it
  overlaps: the viewer has no depth information.

### Guess the building (`hooks/use-quiz.ts`, `components/map/quiz-*.tsx`, `lib/quiz*.ts`)

In every real city, `quiz: true` and `sights: true` enable the game. A sign under
"more cities and worlds" (`QuizBanner`, class `quiz-invite`) opens the game once the buildings are in. The card
first asks what to play (`choosing`): a difficulty (easy, medium, hard), a borough or all
(the areas the questions have, most first; the row is named by the world's `borough` word) and
a kind or all (buildings, museums, landmarks, stations), and says how many buildings that makes
("Only N" from 10 down). A chip that would leave none is struck out (`chipCounts`); a choice
emptied by another change lets go of the kind, then the borough (`fixChoice`). The choice is
remembered (`<world>.quiz.choice`; easy, all, all the first time). A game is every matching
building once, in a random order, those played before last (`gameOrder`): a building is lit,
its sourced clue shown with the name blanked, the visitor picks its name out of four, and
sees how everyone else answered on that difficulty. The header shows the choice and "round r
of N · k right", with a gear back to choosing; after the last building the card says how many
were right (`finished`) and offers Play again, Change and Stop. Stop, the close button or Esc
end it with the map where it was.

- **Data.** `quiz.<locale>.json` (`loadQuiz`, `parseQuiz` in `map/quiz.ts`) is fetched when the
  game opens, and again per language; nothing of the game loads before. A question carries its
  `level` (cumulative: easy's are also medium's and hard's), `group`, `area` and its wrong
  answers per difficulty and scope (`sets`); a round takes `setFor(question, choice)`: the set
  for the game's difficulty and how the choice narrows it (`area`, `group`, `both`), else that
  difficulty's `all`, else `decoys` (an older file without sets plays every difficulty with
  those). A question whose building or any wrong name is not in `sights.json` is never asked.
- **The round** (`useQuiz`): the game's queue gives the building (the played list,
  `localStorage` `<world>.quiz.played` behind try/catch, only orders the next game), `choicesFor`
  shuffles the four names, and the engine holds the building lit
  (`engine.holdSight(id)`: the spotlight of a pinned sight, no other lights up, Esc and the view
  moving do not let it go; `hold` in `sight-state.ts`) and flies to it (`roundView`: the
  building in the part of the screen the card leaves free, landing on scale 1 when near). Its
  name sign stays hidden until the answer; then it goes up as a plain name (`SightSign`, not
  pinned). The visitor can pan, zoom and search meanwhile.
- **The card** (`QuizCard`, class `quiz-card`, a labelled group like the pinned sign): on the
  right from 56rem, left of the tools; below that a sheet at the foot of the screen (between
  640 and 896 px a card on the right would cover the search), and the flight frames the
  building above it. Blanks are bars
  of one width (a name's length gives nothing away), with "From Wikipedia, with the name
  hidden" under the text (CC BY-SA: it is changed), "From Wikipedia" once it is whole. The question follows the building's type
  (`questionKind`: station, bridge, museum, else building). After the pick: the verdict, the
  text whole with the name lit, the right name in the accent and the visitor's marked, and once
  the API answers, each name's share and how many have answered, counted over the four names
  shown (`tallyShares`); "Next building", "Stop" and the article's link.
- **Keys** (`quizKey` in `lib/quiz.ts`, taken in `map-app.tsx` before the map's own): A–D or
  1–4 pick, Enter or N go on (Enter only when no button or link has the focus: Stop, the close
  button and the article's link keep theirs), Enter starts from the choosing step and plays
  again at the end (the same rule), Esc stops; a key held down repeats nothing. Outside a
  round (choosing, the end) the map's buildings light up under the pointer as usual.
- **The answer** goes out with plain `fetch` (`sendAnswer` in `lib/quiz-api.ts`: the visit from
  `currentVisit()`, so admins and programs are not counted, the four names offered, which are
  all the API counts, and the game's `level`, which the API tallies apart), never Apollo. No API, an error or
  no answer within 5 s is no tally: the round ends without the shares (`quizReducer` keeps a
  tally only for the building it was asked for). Analytics hook: `quiz_start`.
- **Small rules.** The questions' file is given 10 s (`AbortSignal.timeout`), then the card says
  there is nothing to play. Play again right after a language change uses the questions the
  game started with (`questionsToPlay`). The last round's button reads "See your score"
  (`isLastRound`). "You're the first" is said only of the visitor's own counted answer
  (`peopleNote`: an admin's browser is not counted). A polite live region tells a screen
  reader the verdict, then the score (`liveLine`).

## Two views: north up and the street grid

Every map opens **north up**. A world drawn both ways (`turn: "grid"` on the `World`: the
thirteen real cities) also has its street-grid view, the map as it was first drawn, as a full
data set in `grid/` inside its data folder (root `CLAUDE.md`, Data contract).

- **The compass is the switch** (`compass.tsx`): in such a world it is a button whose tooltip
  says where north is and what pressing it does (`compass.toGrid`, `compass.toNorth`); in any
  other world it only says where north is.
- **Turning** (`turn` in `map-app.tsx`) writes the view's centre and zoom into the address bar,
  empties the session and flips the tab's `view`; the session's effect, which depends on it,
  points every data URL at the other set (`setMapView`, `viewDataBase` in `map/data.ts`) and
  starts the engine again from the address bar, as a shared link would. A game of Guess the
  building ends first. Nothing of one view is mixed with the other's: `dataUrl()` follows the
  view by default, so the minimap and the quiz follow too. The street walk is the one exception:
  it is the world's own whichever way the map is turned (`worldDataUrl`, below).
- **Remembered per world** in the visitor's preferences (`prefs.view`, `"north"` by default), not
  in the shared link: a link always opens north up. The tab reads it once, when it opens (the
  view is in no markup before the map is in, so the page still hydrates as prerendered): turning
  the map in one tab leaves the others as they are.
- **A street-grid view that does not load** gives way to north up and is forgotten
  (`prefs.view` back to `"north"`), so no visitor is left on a view whose map never comes and
  whose compass, the one way out, is never drawn.
- The About notes say so in each language: north is up, and the compass turns the map the way
  it was first drawn.

## The street walk (`src/walk/`, `components/walk/`)

In a world with `walk: true` whose manifest names `walk` (the data has `walk/`), the
city can be walked at street level, in 3D: on foot, at the wheel and on the water. The root
`CLAUDE.md` has the data (`walk/walk.json`, `walk/cells/<i>_<j>.bin`) and the design is
`docs/superpowers/specs/2026-11-16-street-walk-design.md`.

- **One walk for both views.** The walk is in metres, so it is the world's own (`walk/` of its
  own folder, never `grid/`): its files come through `worldDataUrl` with the version the
  world's own manifest names. North up that is the map's manifest; turned to the street grid,
  whose manifest names no walk, `map-app.tsx` reads the world's own beside it
  (`loadWorldManifest`, `walkManifest`), and the person stands in the tools once it is in. On
  the map side everything goes through the engine's current projection: `mapFrame` (in
  `walk/load.ts`) takes the walk's metres to the map's px through lon/lat, and the drop
  (`dropAtMap`, `pickDeck`) and the lit ways (`waysNearMap`, `dropHighlight`) take it; the way
  back centres the map on you with `engine.projection`. Turning the map starts a new engine; the
  compass is not there while walking, so a walk never outlives its map.
- **Nothing of it is in the map's first bundle.** `walk-screen.tsx` is the only way in: its
  default export is reached by `import()` from `useStreetWalk` (`hooks/use-street-walk.ts`,
  the walk as the map sees it) when a walk opens, and three.js and every module under
  `src/walk/` come with it. First the tiny `walk/webgl.ts` says whether the browser can draw
  it at all (WebGL 2, and a browser that can unzip the squares): otherwise a toast says so and
  nothing more is downloaded. It is asked as soon as the person is picked up (dragged or
  tapped), before the drop's squares are fetched or "Let go to walk here" is said. The map itself
  carries only the person's button (`walk-person.tsx`, `map/person.ts`), the hook, the walk
  link's parser (`map/hash.ts`) and the walk's CSS; `map/walker.ts` and the drop's data
  (`walk/load.ts`) are imported when the person is picked up or a walk opens.
- **Getting in.** The little person stands in the tool column (in the map's pixel style, its
  shirt the accent; not anyone else's figure). Drag it onto the map: the ways near the pointer
  it can stand on light up (`dropHighlight`, from the squares under the pointer, read as it
  moves) and it dangles over the spot with "Let go to walk here" or "No street here". A point
  of the map is taken as the map draws it (`WalkData.dropAtMap`): bridges and overpasses are
  drawn raised by z·kz, so a deck is hit where it is drawn (`pickDeck`, in map px, within its
  half-width) and not at its footprint (71 m away for the Brooklyn Bridge's 41 m span); off
  any deck, `snapDrop` puts it on the nearest sidewalk or street to the ground point within
  150 m, facing along it; nothing near is the "No street here" toast and no walk. A tap on the
  person then a tap on the map does the same (`armed`, the map's own tap taken by the hook;
  its sign says tap or click after what pressed the person; Esc lets go). **W** (free among
  the map's keys), or the button from the keyboard, puts it down in the middle of the map. A
  link `#walk=lat,lon,heading` opens the walk there (`parseWalkHash`, also on `hashchange`; a
  link carries no height, so on a deck's footprint it opens on the deck), and the walk writes
  one through `writeHash` whenever you stand still. Analytics: `walk_start` through
  `siteEvent` with `world`, Rybbit included, once the walk has opened.
- **Full screen** (`.walk-full` in `globals.css`): the owner asked for the map "in the bottom
  left side with just the streets just like it works on GTA" instead of beside the walk, so the
  walk takes the whole screen. The map's `MapEngine` stays alive underneath, hidden and paused
  (`setPaused`, from the hook while walking: nothing drawn, life included, and it does not follow
  you); its other signs give way (search, banners, quiz, tools, its own minimap, the building
  spotlight). The credit stays, in the bottom-right corner. M or "Back to the map" leaves with the
  map centred where you are (on a bridge, its deck as the map draws it, from the game's own
  height), from the moment the walk is asked for: while its code downloads, while it loads and
  after it fails. A walk link followed while walking takes you there (`goTo`, the game's
  `teleport`); the map itself is not a way to move you any more.
- **The minimap** (`street-minimap.tsx`, drawn by `walk/minimap.ts`): a small square sign in the
  bottom-left corner (176 CSS px, scaling from 96 to 128 on narrow or short screens via
  `--walk-mm` on `.walk-pane`, clear of the safe-area insets), just the streets, centred on you and
  turned with you (the way you face is up; your heading: on foot where you look, at the wheel
  the car's), zoomed out with your speed (`minimapSpan`: 150 m across standing, on foot or
  swimming, out to 450 m at 30 m/s and over, eased over about half a second; at once under
  reduced motion, though it still turns). Pixel art: an odd number of pixels across, each two
  (or so) CSS px and a whole number of device pixels, shown without smoothing; every pixel one
  tone. The streets (`StreetEdge`s cut to each square, `squareSegments`) at their real width
  (at least 1.2 px) in a light paper (`concrete`), the major classes (secondary and up) a touch
  brighter (`markingWhite`), the elevated ways (bridges, highways) over them in `salmon`; the
  water the palette's deep water from each square's mask, and past the edge of the data as the
  walk lays its open water (`offDataWater`); the land, and a 3 px rim, the sign's dark. You are
  a pixel arrow in the accent at the middle; north a little paper triangle in the rim. No other
  marks, no labels. A picture for a screen reader named once (`walk.minimap`); no target for a
  pointer (`pointer-events: none`), so a thumb on it reaches the stick under it; under the wasted
  screen and the signs. Its cost: each square's segments are made once, the first time it is in reach (six a drawing at
  most, the nearest first), and dropped when the world lets the square go; a drawing (at most 20
  a second, none while nothing has moved) runs each segment in reach through the transform and
  fills the pixel rows it covers (`rasterSegments`: a capsule, one run a row), reads the masks
  for the pixels no line covers, and puts the picture: about 0.15 to 0.25 ms in a desktop
  Chrome. No Path2D, no antialiasing to undo, nothing read back from the canvas.
- **The screen** (`WalkScreen`): checks WebGL 2 again (`canDrawWalk`), reads `walk.json`
  ("couldn't start" with Try again, on a new canvas, and Back), builds
  `WalkView` (the renderer) and `WalkGame` (the game: `game.ts` and the modules it ties
  together), and takes the keys while it is open (not while typing or while a dialog is open:
  the map's own keys stand aside), the mouse through pointer lock (a click on the view asks,
  "Click to look around" until then, Esc lets go), and on a touch screen the touch pad. New
  York's first walk of the visit, opened within 400 m of the manifest's `start`, finds a red
  supercar parked there (`starter`; put elsewhere before its squares are in, or after 15 s
  whatever they do, it is given up, so the streets still park). A phone may take the GPU back
  (`webglcontextlost`): the walk says it stopped, and Try again opens where you were.
- **Automatic quality** (`walk/quality.ts`, `QualityLadder`): under 30 fps for 3 s (counted a
  few seconds after the first squares are in, while the page is in view), one step down, then
  3 s more to see: the water's reflections, then fewer people and cars (150 → 90 → 60 people,
  70 → 45 → 30 cars: `setCrowd`; a touch screen starts at 90 people and 45 cars), then the pixels a
  size bigger, up to 5, unless the visitor chose one. It never steps back up in a walk (quality
  that comes and goes reads as a bug, and a phone slow in one street is slow in the next); the
  crowd and the pixel size it reached stay for the visit's next walk.
- **The signs** (`walk-hud.tsx`, text from `walk/hud-text.ts`): the corner sign with the life
  bar, always (20 pixel cells of 5, green, amber under 50, red under 25, flashing on a hit,
  "Life 64 of 100" for a screen reader), the damage bar beside it at the wheel or "Wrecked",
  the speed in the world's units (`units: "imperial"` is mph, else km/h) and the vehicle's
  name, the explosion warning and countdown, the line of keys built from the current bindings
  (not on touch), "F get in the taxi",
  the messages, and the buttons (controls, back to the map: above even the wasted screen). A
  hit reddens the view's edges (a plain red frame under reduced motion). React hears the game
  only when what the signs say changes; what fades every frame goes to the DOM through refs.
- **The wasted screen** (`wasted-overlay.tsx`): the word ("WASTED", "DETONADO", "ACABADO") in
  Tiny5, paper white outlined one of its own pixels wide, over a vignette dithered in whole
  pixels (a Bayer matrix on a small canvas), faded as `wastedAt` says; said once in a polite
  live region (`wastedSaid`); a key or a tap skips once it is up. The greying, the slow motion
  and the lifting camera are the game's and the view's.
- **The controls** (`controls-menu.tsx`, a shadcn `Dialog`, P or its button): every action by
  group with two keys; a key button waits for the next key (Esc stops waiting) and `rebind`
  takes it from whatever it would clash with; "Reset to defaults"; the pixel size (1 to 6) and
  the sound switch. Defaults are GTA's keyboard plus turning on the arrows and M for the map
  (`walk/controls.ts`).
- **Motorcycles** share the road-vehicle simulation, traffic and kerb parking (`TRAFFIC_MIX`).
  Use the vehicle interaction key to mount or dismount. The bike leans into tight turns at low
  speed and follows wider arcs at speed. Analog steering scales the available turn, and the
  chase camera anticipates curves. The front and rear brakes slow the bike while it turns, and
  it backs up at walking speed. Hard impacts and landings throw the rider off and deal damage
  based on the impact. Survivors slide to a stop and get back up.
- **Touch** (`touch-pad.tsx`): the left half moves (including over the minimap) and the right half
  looks. Each gesture keeps its own finger, with no layout reads during a drag. The bottom-right
  controls stay clear of the minimap and the credit. At the wheel, Get out stays below the horn,
  camera, and brake. The HUD fits the safe-area insets and puts messages below the life sign.
- **Critical vehicle damage** (`walk/vehicles.ts`): a road vehicle loses power and catches fire
  for eight seconds at full damage. You can bail out while it rolls if a door or end is clear.
  The explosion knocks nearby pedestrians down and damages other vehicles and the player, even
  when driving another vehicle. An occupant of the source vehicle dies. Blast damage falls off
  from the hull, and secondary wrecks start their own eight-second fuses. Sinking puts out the
  fire and clears the fuse. Boats sink when critically damaged.
- **Punching**: left-click while the pointer is locked, press E on foot (rebindable), or tap
  Punch. The fist swings toward the reticle (`punch-view.tsx`) and the game checks the nearest
  upright pedestrian along the view (`walk/punch.ts`). A hit requires a clear path and briefly
  knocks the pedestrian down. The overlay gives a hit marker and uses a still fist under
  reduced motion. Existing custom E bindings take priority when loading older settings.
- **The water** (the rules and their numbers in `walk/water.ts`, the shader in
  `render/materials.ts`, the mirror in `render/view.ts`): the owner asked for it "prettier
  according to" a write-up of layered pixel-art water, whose ideas are re-made here for a
  first-person view. Every layer picks one palette tone per pixel, never a blend; where two
  tones meet, the line is crossed in a 4 × 4 Bayer pattern over a few pixels. Each square with
  water has its own surface (and the open water lies only where no square is shown, so the
  water is drawn once, after the ground's depth), shaded by a field made once from the data's
  `shore` (`shoreField` in `render/shore.ts`: the distance to land, smoothed so the bands
  follow the bank, which way the land lies, and the land's own distance to the water; a wet
  square whose data lacks `shore` is drawn as the open water is, never a hole). Past the edge of
  the data the open water lies only where no shown square beside it is all land, so where the
  data ends inland the city ends in the fog's wall. The layers: **depth** (a teal shallow rim at
  the shore, 2 m but never more than a few pixels across, a light rim, the base, the deep beyond
  about 14 m), as the shore says at any angle, darker away from the land from a bridge as from
  the water (an angle band once drew a dark ring round anyone looking down from a bridge);
  **the horizon** (towards it the sky takes the depth back a shade at a time, up to the map's
  water, so along any look outwards the water changes with the shore, then only lightens);
  **reflections** (a camera mirrored under the surface
  draws everything but the sky, the water, the ground and the particles into a picture of the
  drawing's size, half of it on a touch screen; the water reads it in three flat tones, one,
  two and three shades under the water they lie on, so they always show, its rows shifted
  sideways by whole pixels the farther they are under their foot (a pixel whose own texel is
  sky takes a neighbour's that sways onto it, `mirrorSource`, so a cable is not dotted), a
  shade fewer at a time with the fog along the mirrored path); **the shore** (the first metre
  of land a shade darker, not on a pier nor on what is painted over one, a plaza or a path on
  it; on a near, lit shore a light lapping line two or three cells out, a pixel or
  two wide, in dashes travelling along it; on a quiet one, farther than 150 m or facing away
  from the sun, a dark line where it meets the water instead; a broken light line at the
  waterline of what stands in the water, bridge piers, piles and boats, whose walls reach down
  to it); **the living surface** (short horizontal dashes a shade lighter or darker, one in
  some squares of a world grid whose squares double where they would be too small on screen,
  so they stay a few pixels apart, drifting and showing for part of the loop); **glints** on
  the open water, new places every loop; and **ripple rings** round every splash, a person
  knocked off a quay too (`particles.ts`; the crowd says who went in, `CrowdEvents.splashes`). Every motion is a whole number of cycles in a 5 s loop. Under reduced
  motion nothing on the water moves (no wobble, no glints, the lapping on its near ring, the
  dashes still); the rings, being events, still show. What lies on the water or is the ground
  goes on the layer `NOT_MIRRORED`; the shore's own faces mark themselves in the mirror's
  alpha, so they get no light line. The mirror costs about one more drawing of the city: it is
  drawn only when a square's water within 500 m is in the camera's view (`waterInView`), and
  let go for the rest of the walk when the frames that drew it stay under 40 fps for 2 s
  (`SlowWatch`: a slow street far from the water says nothing of the mirror's cost; a frame
  over 1 s is a gap); the automatic quality's first step lets it go too.
  `view.setReflections(on)` sets it again, `view.reflections` says whether it is on.
- **Billboards** (`render/billboards.ts` where and what, `billboard-mesh.ts`,
  `billboard-material.ts`): the owner asked to "put the billboards in times square". A world's
  `billboards` (areas: lon, lat, a radius in metres) say where; New York's is Times Square,
  centred where Broadway crosses Seventh Avenue as the walk's streets have it (the bowtie's
  waist), 215 m round, so West 42nd and West 47th Street are in. A wall there carries screens when
  it is a straight run of its footprint (edges turning under 12° are one wall) at least 8 m long
  (taken in pieces of about 36 m), its volume stands on the street (base ≤ 6 m) and is tall (top ≥
  15 m), and it faces open ground: probes from three points along it, 3 to 15 m out (Manhattan's
  side streets are 18 m from front to front), meet no volume rising above 6 m, and the middle one
  ends inside the area. Walls near the centre are taken first and more often, with two or three
  screens stacked up them (one or two further out, one at the edge), from 6 m up to 2 m under the
  top (60 m at most), each 60 to 90% of the wall wide (wider near the centre), 1:1 to 3:1, 0.3 m
  off the wall in a dark housing. Each square's share of an area's 120 screens is the share of the area it
  holds; New York's has 111. All of it from the data and hashes of each volume's seed and wall,
  so the screens are the same every visit; a square's are hung (`WalkView.hangBillboards`, one
  square a frame, about 0.2 to 1.3 ms) once it and every square round it are in, the probes
  reaching into them, as one instanced mesh of its group: one draw call a square, no measurable
  frame time at the waist (5.5 ms against 5.2 ms a frame, within the noise, 60 fps both, 1440 ×
  900 at pixel size 3). What they show (`screenOf`, by hash): a slideshow of big pictograms on a
  flat field (a new one every 3 s), a ticker band of coloured blocks scrolling under a picture,
  colour bands sweeping (diagonal, sideways or rings), or a pictogram blinking or pulsing between
  two palettes; every loop a whole number of seconds. The pictograms are drawn in code, 16 × 16
  (a star, theatre masks, music, a film clapper, a cup, a sneaker, a heart, a lightning bolt).
  Pixel art in LED pixels of 0.25 m, every pixel one of the palette's bright colours exactly
  (`SCHEMES`: taxi yellow, reds, blues, greens, pinks, oranges, white, and the darks), gradients
  in a 4 × 4 Bayer pattern of the screen's own pixels, a dark frame round each, then the fog and
  the wasted greying (`fogged`); far away whole blocks of its pixels take one pixel's colour, so
  nothing shimmers. **No brands, no logos, no letters or digits anywhere** (nothing to
  translate). Under reduced motion every screen keeps one frame. Not in the minimap, not solid
  (nothing reaches a wall 6 m up); a palette without their ramps shows none.
- **Brooklyn Bridge** (`render/brooklyn-bridge.ts`): the mapped stone tower footprints and heights
  give the street walk its paired Gothic arches, buttresses and stone courses. The raised central
  promenade is painted with transverse wood boards. Diagonal stays supplement the packed cables.
  The landmark uses the existing street walk cells and rides on the same road and footway decks.
- **Decks and rails** (`world.ts`): elevated ways often overlap (the data's widths are wider
  than the gaps between its lines), so which deck you are on is told by your history and your
  direction (`surfaceUnder`'s `on` and `going`). You stay on the way you are on while its strip
  holds you, whatever rises or falls beside it; another takes over only where the two are one
  surface (within 0.2 m for a car, 0.09 m for a walker: less than either's snap down) and goes
  your way clearly better (a car's direction is where it will point in half a second, so a
  driver turning onto a branch at a fork gets it). On foot, proximity to a footway also counts
  when both decks are level, so a walker following the Brooklyn Bridge promenade can leave the
  adjacent roadway before their grades diverge. Coming off a way's end or edge, landing or
  put down, you are on the deck nearest your height that fits best: nearest its line as a share
  of its half-width, its direction nearest yours, of the kind you were on (footway after
  footway); a car goes onto a footway only where no roadway is, and ties go to the deck nearest
  your height, never to the higher. A car (and a walker) keeps the way it was last on through
  the air and comes down on it. A way's round end counts only where no way holds the point
  beside its line, where it stands well above them (the outside of a bend), or where it is
  nearer your height than what is beside (the outside of a joint, a ledge the data leaves
  between two ways' ends), so where one way ends and the next goes on down there is no ledge.
  A deck holds you 0.5 m past its rails. **A rail stands for a body on its own way** unless what
  lies 0.8 m past it (a deck, the ground) is within 0.5 m of the deck: where a branch parts from
  yours, its rail holds you on yours. For anyone else a rail is open where another way's deck is
  within 3 m of it (`JOIN_HEIGHT`: a car and a rail), so a car on the other way, in whose lanes
  it lies, passes. Rails are closed round the outside of a bend, and each square gives the
  pieces along its own stretch, so none is missing where a way crosses into the next square.
  In a way's strip, from 0.5 m under its deck (three times its grade there, a car's nose on a
  steep ramp, where that is more) to 5 m over it, no volume is a wall: the towers' openings, the
  Queensboro's columns under its upper deck; at a gentle ramp's foot that reaches only its
  first 6 m.
- **What it keeps**: only the bindings, in `localStorage` `tinyworlds.walk.controls.v1` behind
  try/catch (`loadBindings` gives a stored set out again through `rebind`, so a hand-edited
  one cannot bind a key to two clashing actions). The pixel size and the sound last for the
  visit, in memory. It sends nothing (no API): the privacy policy lists the keys under
  `#your-browser`.
- **The modules** (`src/walk/`, no React): `format.ts` `walk-index.ts` `cell.ts` `geo.ts`
  (the data, in world metres east and north of the projection's origin), `load.ts` (fetching
  it, `?v=<manifest.walk>`, and `mapFrame`: the walk on the map being shown), `world.ts` (surfaces, water, walls), `player.ts` `health.ts`
  `wasted.ts` `spawn.ts` `drop.ts`, `vehicles.ts` `collide.ts` `crashes.ts` `doors.ts`
  `fleet.ts` `ferries.ts` `tunnels.ts`, `roads.ts` `traffic.ts` `lights.ts` `signals.ts`
  `people.ts`, `cameras.ts`, `sound.ts`, `controls.ts`, `hud-text.ts`, `webgl.ts`, `water.ts`,
  `quality.ts`, `minimap.ts`, `game.ts`;
  `render/` is the three.js side (`view.ts` with its streaming, `cell-mesh.ts`
  `deck-mesh.ts` `shore.ts`, `billboards.ts` `billboard-mesh.ts` `billboard-material.ts`,
  `models.ts` `particles.ts`, `palette.ts` `materials.ts`). The
  production build has no `window.walk`: development builds put the game there for the
  console (`walk.sim(5)`, `walk.state`).

## Design

Every panel is a black enamel "sign" (`sign` utility) with paper-white lettering and the world's
accent (the `taxi` token: taxi yellow in New York) for whatever is on; buttons are round `bullet`s. Signs are dark in **both** themes, so shadcn's
`dark:` variant is always on (see the `@custom-variant` at the top of `globals.css`). The time-of-day setting defaults to a six-minute cycle. Day, Night and System hold a fixed
grade. The map and Street Walk use the same clock and lookup tables in `src/map/daylight.ts`.
The `dusk` class on `<html>` controls the interface colours. Fonts: Archivo (UI, weights only) and Tiny5 (the wordmark), via `next/font/google`.
Tiny5 is preloaded, Archivo is not (its fallback has the same measure; on a slow connection it
would hold up the stylesheet and the hero). next/font does not write the preload tag for our
pages, because it looks them up as `page.home`/`page.map` while its manifest says `page`, so the
layout writes it from that manifest (`lib/font-preloads.ts`); without it the wordmark showed in
a fallback font first. The badges' pixel art (`PixelIcon`) is one SVG path per colour
(`lib/pixel-paths.ts`) and a wall's stones one short class (`stone` in `globals.css`): the front
page bakes hundreds of both into its HTML.

Tokens live in `:root` in `globals.css` (`--fog`, `--sign`, `--paper`, `--taxi`, …) and are
exposed to Tailwind as `bg-sign`, `text-paper-dim`, `bg-taxi`, etc.

## Conventions and gotchas

- Named exports, `@/` imports, no browser-native modals (shadcn `Dialog`), settings in
  localStorage always behind try/catch.
- Change the address bar only through `writeHash()` / `replaceUrl()` (`map/hash.ts`).
- Before `next build`, move `public/data` away by **absolute** path and move it back the same
  way (a cleanup that relies on the working directory will leave it stranded).
- State that changes every frame is written to the DOM through a ref (see `credit-strip.tsx`),
  not through React state.
- Write `backdrop-filter` **without** the `-webkit-` twin: the CSS pipeline adds the prefix, and
  when both are written it keeps only the prefixed one (Chrome then shows no blur).
- A Radix tooltip and popover on the same button both set `data-state`; style open buttons with
  `aria-expanded` / `aria-pressed` instead.
- Keyboard shortcuts are in `map-app.tsx` and are ignored while typing or while a dialog or the
  settings panel is open; while a street walk is open they stand aside and the walk's own
  (`walk-screen.tsx`, by `KeyboardEvent.code`, rebindable) take over.
