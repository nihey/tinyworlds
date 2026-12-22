"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { DonateDialog } from "@/components/donate/donate-dialog";
import { ExploreBanner } from "@/components/map/explore-banner";
import { WalkPerson } from "@/components/walk/walk-person";
import { useI18n } from "@/hooks/use-i18n";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useQuiz } from "@/hooks/use-quiz";
import { usePrefs } from "@/hooks/use-prefs";
import { useStreetWalk, walkLinkView } from "@/hooks/use-street-walk";
import {
  useDocumentLanguage,
  useDonationReturn,
  useFunnelVisit,
  usePresence,
} from "@/hooks/use-site-effects";
import { useCityWeather } from "@/hooks/use-city-weather";
import { MapWeather } from "./map-weather";
import { useTheme } from "@/hooks/use-theme";
import { API_URL, paymentLinkFor } from "@/lib/donate";
import { prefsStore, type MapView } from "@/lib/prefs";
import { quizKey } from "@/lib/quiz";
import { cn } from "@/lib/utils";
import { textsFor } from "@/lib/sight-sign";
import { afterTiles } from "@/map/after-tiles";
import {
  dataUrl,
  loadHoods,
  loadLife,
  loadManifest,
  loadPlaces,
  loadSights,
  loadSightTexts,
  loadWorldManifest,
  setMapView,
} from "@/map/data";
import type { Sight, SightTexts } from "@/map/sights";
import type { Locale } from "@/i18n/locale";
import { createLife } from "@/map/life";
import { MapEngine } from "@/map/engine";
import { formatHash, parseHash, writeHash } from "@/map/hash";
import type { Manifest, Place } from "@/map/manifest";
import { createSearchIndex } from "@/map/search";
import { useWorld } from "@/components/site-provider";
import { AboutDialog } from "./about-dialog";
import { CityLightFilter } from "./city-light-filter";
import { CreditStrip } from "./credit-strip";
import { LoadErrorDialog } from "./load-error-dialog";
import { MapBenefactors } from "./map-benefactors";
import { Minimap } from "./minimap";
import { placeMeta } from "./place-types";
import { QuizBanner } from "./quiz-banner";
import { QuizCard } from "./quiz-card";
import { SearchSign } from "./search-sign";
import { SettingsPanel } from "./settings-panel";
import { SightSign } from "./sight-sign";
import { Splash } from "./splash";
import { ToolColumn } from "./tool-column";

declare global {
  interface Window {
    tinyworld?: MapEngine;
  }
}

interface Session {
  manifest: Manifest;
  engine: MapEngine;
}

const PAN_STEP = 160; // CSS px per arrow key press
/** The whole page: the map's two canvases, and the signs floating over them. */
export function MapApp() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const windowsRef = useRef<HTMLCanvasElement>(null);
  const marksRef = useRef<HTMLCanvasElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const [attempt, setAttempt] = useState(0);
  const [session, setSession] = useState<Session | null>(null);
  const [failed, setFailed] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [placesFailed, setPlacesFailed] = useState(false);
  // asks for the places at once, once there is a map to ask for: the search box was opened
  const wantPlacesRef = useRef<() => void>(() => {});
  // whether this world has outlines to draw: known once hoods.json is in, and some have none
  const [hasHoods, setHasHoods] = useState(false);
  // the buildings that light up, the one lit now, and what Wikipedia says in the loaded language
  const [sights, setSights] = useState<Sight[]>([]);
  const [lit, setLit] = useState<{ id: string; pinned: boolean } | null>(null);
  const [sightTexts, setSightTexts] = useState<{ locale: Locale; texts: SightTexts } | null>(null);
  const [query, setQuery] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [donateOpen, setDonateOpen] = useState(false);
  // the city the donate sign opens with chosen, if any
  const [donateCity, setDonateCity] = useState<string | null>(null);
  const openCityDonation = (city: string) => {
    setAboutOpen(false);
    setDonateCity(city);
    setDonateOpen(true);
  };

  const [prefs, setPrefs] = usePrefs();
  const weather = useCityWeather(prefs.weather);
  const fixedLight = useTheme(prefs.theme);
  const { t, locale, copy } = useI18n();
  const world = useWorld();
  useDocumentLanguage(locale, copy.title);
  useDonationReturn();
  useFunnelVisit();
  usePresence();
  // donations are taken when the build names an API or a checkout for this language
  const takesDonations = API_URL !== "" || paymentLinkFor(locale, world.id) !== null;
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const lightMode = prefs.theme === "cycle" && !reducedMotion ? "cycle" : fixedLight;
  const compact = useMediaQuery("(max-width: 639px)");
  // Guess the building's card is a sheet at the foot of the screen until it fits beside the search
  const quizSheet = useMediaQuery("(max-width: 895.98px)");

  const engine = session?.engine ?? null;
  // which way the map is turned: north up, or (in a world drawn both ways) to its street grid.
  // This tab's own: the stored choice is read once, so turning the map in another tab leaves
  // this one as it is. Read before the first effect (nothing of it is in the markup until the
  // map is in, so the page still hydrates as prerendered) to ask for one view only.
  const [view, setView] = useState<MapView>(() =>
    world.turn && typeof window !== "undefined" && prefsStore.getSnapshot().view === "grid"
      ? "grid"
      : "north",
  );
  // the world's own manifest, whichever way the map is turned: the street walk is one for both
  // views, and that manifest names its version (north up it is the map's own; turned to the
  // street grid it is read beside the map's)
  const [walkManifest, setWalkManifest] = useState<Manifest | null>(null);
  const [draggingWalker, setDraggingWalker] = useState(false);

  // the street walk: the person put down on the map, the walk over it, and the way back
  const street = useStreetWalk({
    engine,
    manifest: session ? walkManifest : null,
    canvasRef,
    sights,
    // the map's other signs give way
    onOpening: () => {
      quizRef.current.stop();
      setQuery("");
      setSettingsOpen(false);
    },
  });
  // the hook's ref and setter stay the same object for the page's life
  const { walking, walkingRef, setArmed } = street;

  // Load the manifest, then start the engine on the two canvases; places and hoods follow.
  // Turning the map starts it all again on the other view's data, where the map was.
  useEffect(() => {
    const canvas = canvasRef.current;
    const marks = marksRef.current;
    if (!canvas || !marks) return;
    const abort = new AbortController();
    let started: MapEngine | null = null;
    // what waits for the first view's tiles (afterTiles), dropped with the map
    const waiting: { cancel: () => void }[] = [];
    setMapView(view);

    // turned to the street grid, the walk's version is in the world's own manifest: asked at
    // once, beside the map's (a failure only leaves the walk out of this view)
    const own =
      world.walk && view === "grid" && world.turn === "grid"
        ? loadWorldManifest(abort.signal)
        : null;
    own?.catch(() => {});

    (async () => {
      try {
        const manifest = await loadManifest(abort.signal);
        if (abort.signal.aborted) return;
        const live = new MapEngine({
          canvas,
          marks,
          windows: windowsRef.current ?? undefined,
          manifest,
          tileUrl: (z, tx, ty) => dataUrl(`tiles/${z}/${tx}_${ty}.webp`, manifest.build),
          fileUrl: (path) => dataUrl(path, manifest.indexes),
          reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          start: parseHash(window.location.hash) ?? walkLinkView(window.location.hash, world),
          accent: world.accent.color,
        });
        started = live;
        window.tinyworld = live; // a handle for the console: tinyworld.flyTo({ lon, lat })
        setSession({ manifest, engine: live });
        if (world.walk) {
          if (!own) setWalkManifest(manifest);
          else
            own
              .then((m) => {
                if (!abort.signal.aborted) setWalkManifest(m);
              })
              .catch(() => {});
        }

        // the map is usable without these, and the first view's tiles come before them: the
        // search index and the outlines are half a megabyte that would share their connection
        const places = afterTiles(live, () => {
          loadPlaces(manifest.indexes, abort.signal)
            .then((loaded) => {
              if (!abort.signal.aborted) setPlaces(loaded);
            })
            .catch(() => {
              if (!abort.signal.aborted) setPlacesFailed(true);
            });
        });
        wantPlacesRef.current = places.now;
        waiting.push(
          places,
          afterTiles(live, () => {
            loadHoods(manifest.indexes, abort.signal)
              .then((hoods) => {
                if (abort.signal.aborted) return;
                live.setHoods(hoods);
                setHasHoods(hoods.length > 0);
              })
              .catch(() => {});
          }),
        );
        loadLife(manifest.indexes, abort.signal)
          .then((life) => {
            if (!abort.signal.aborted) createLife(live, life);
          })
          .catch(() => {});
        // the outlines of the buildings that light up: once the map is drawn, never before it
        if (world.sights) {
          waiting.push(
            afterTiles(live, () => {
              loadSights(manifest.indexes, abort.signal)
                .then((list) => {
                  if (abort.signal.aborted) return;
                  // under the walk no building lights up: they will when it closes
                  if (!walkingRef.current) live.setSights(list);
                  setSights(list);
                })
                .catch(() => {});
            }),
          );
        }
      } catch (error) {
        if (abort.signal.aborted) return;
        // a street-grid view that will not load gives way to the map north up, and is forgotten:
        // no visitor is left on a view whose map never comes, with no compass to leave it by
        if (view === "grid") {
          prefsStore.set({ view: "north" });
          setView("north");
          return;
        }
        setFailed(true);
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    })();

    return () => {
      abort.abort();
      wantPlacesRef.current = () => {};
      for (const { cancel } of waiting) cancel();
      started?.destroy();
    };
  }, [attempt, view, walkingRef, world]);

  const retry = () => {
    setErrorMessage(null);
    setFailed(false);
    setSession(null);
    setWalkManifest(null);
    setPlaces(null);
    setPlacesFailed(false);
    setHasHoods(false);
    setSights([]);
    setLit(null);
    setAttempt((n) => n + 1);
  };

  // the lit building, and its article in the visitor's language (asked for the first time a
  // building lights up, and again when the language changes)
  useEffect(() => engine?.on("sight", setLit), [engine]);
  const sightById = useMemo(() => new Map(sights.map((s) => [s.id, s])), [sights]);
  const asking = useRef<Locale | null>(null);
  useEffect(() => {
    if (!session || !lit || textsFor(sightTexts, locale) === "ready" || asking.current === locale)
      return;
    asking.current = locale;
    loadSightTexts(session.manifest.indexes, locale)
      .then((texts) => setSightTexts({ locale, texts }))
      .catch(() => setSightTexts({ locale, texts: {} }))
      .finally(() => {
        if (asking.current === locale) asking.current = null;
      });
  }, [session, lit, locale, sightTexts]);
  const litSight = lit ? sightById.get(lit.id) : undefined;
  const litText =
    litSight && sightTexts?.locale === locale ? sightTexts.texts[litSight.id] : undefined;

  // Guess the building: a round holds its building lit, so the article loaded above is its own
  const quiz = useQuiz({
    engine,
    sights,
    build: session?.manifest.indexes ?? null,
    locale,
    compact: quizSheet,
  });
  const quizOn = quiz.state.phase !== "off";

  // The compass turns the map (a world drawn both ways): the other view opens on the same spot
  // and zoom, read from the address bar as a shared link would be. A game ends first: its
  // building's outline belongs to the view it was lit in.
  const turn = () => {
    if (!engine) return;
    if (quizOn) quiz.stop();
    writeHash(formatHash({ ...engine.getCentre(), scale: engine.getView().scale }));
    setSession(null);
    setWalkManifest(null);
    setPlaces(null);
    setPlacesFailed(false);
    setHasHoods(false);
    setSights([]);
    setLit(null);
    const next = view === "grid" ? "north" : "grid";
    setView(next);
    setPrefs({ view: next });
  };
  // a round holds its building lit: the map's own sign for it waits until it is answered
  const quizRound = ["loading", "asking", "answered"].includes(quiz.state.phase);
  const quizArticle = quiz.sight && litSight?.id === quiz.sight.id ? litText : undefined;
  // the keys read the game as it is now, without the key handler being made again each round
  const quizRef = useRef(quiz);
  useEffect(() => {
    quizRef.current = quiz;
  });

  // settings → engine
  useEffect(() => engine?.setHoodLines(prefs.hoods), [engine, prefs.hoods]);
  useEffect(() => engine?.setLife(prefs.life), [engine, prefs.life]);
  useEffect(() => engine?.setReducedMotion(reducedMotion), [engine, reducedMotion]);

  // the view lives in the URL, so any spot can be shared
  useEffect(() => {
    if (!engine) return;
    const write = () => {
      // while walking the address holds the walk link, written by the walk
      if (walkingRef.current) return;
      const centre = engine.getCentre();
      const hash = formatHash({ ...centre, scale: engine.getView().scale });
      if (window.location.hash !== hash) writeHash(hash);
    };
    const off = engine.on("settle", write);
    const onHashChange = () => {
      // a walk link is the walk's (useStreetWalk)
      const view = parseHash(window.location.hash);
      if (view && !walkingRef.current) engine.flyTo(view);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => {
      off();
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [engine, walkingRef]);

  const index = useMemo(
    () => (places ? createSearchIndex(places, world.search) : null),
    [places, world],
  );

  const choosePlace = useCallback(
    (place: Place) => {
      if (!engine) return;
      const view = engine.getView();
      const limits = engine.getScaleLimits();
      // show about `span` metres of ground across the shorter side of the view
      const pxPerMetre = engine.manifest.geo.k * Math.SQRT2;
      let fitted = Math.min(view.width, view.height) / (placeMeta(place.t).span * pxPerMetre);
      // close to native size, land exactly on it: that is where the pixel art is crisp
      if (fitted > 0.55 && fitted < 1.6) fitted = 1;
      const scale = Math.min(Math.max(place.s ?? fitted, limits.min), Math.min(limits.max, 2));
      engine.setPin({ lon: place.lon, lat: place.lat, name: place.n });
      engine.flyTo({ lon: place.lon, lat: place.lat, scale });
    },
    [engine],
  );

  const clearPin = useCallback(() => engine?.setPin(null), [engine]);

  const share = useCallback(async () => {
    if (!engine) return;
    const centre = engine.getCentre();
    writeHash(formatHash({ ...centre, scale: engine.getView().scale }));
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t.share.copied, { description: t.share.copiedDetail });
    } catch {
      toast.error(t.share.failed, { description: url });
    }
  }, [engine, t]);

  // keys
  const walkKeyRef = useRef(street.putDownAtCentre);
  useEffect(() => {
    walkKeyRef.current = street.putDownAtCentre;
  });
  useEffect(() => {
    if (!engine) return;
    const onKeyDown = (e: KeyboardEvent) => {
      // the walk takes the keys while it is open
      if (walkingRef.current) return;
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)))
        return;
      if (document.querySelector('[role="dialog"]')) return; // a dialog or the settings panel has the keys
      // a round of Guess the building takes A–D and 1–4, Enter and N, and Esc first
      const game = quizRef.current;
      const action = quizKey(game.state.phase, {
        key: e.key,
        repeat: e.repeat,
        onControl: !!target?.closest("button, a, input, [role=button], [role=option]"),
      });
      if (action) {
        if (action === "stop") game.stop();
        else if (action === "next") game.next();
        else if (action === "start") game.start();
        else if (action === "again") game.again();
        else if (game.state.phase === "asking") game.pick(game.state.choices[action.pick]);
        e.preventDefault();
        return;
      }
      const toggle = (key: "hoods" | "tilt" | "minimap") =>
        prefsStore.set({ [key]: !prefsStore.getSnapshot()[key] });

      switch (e.key) {
        case "/":
          searchRef.current?.focus();
          break;
        case "+":
        case "=":
          engine.zoomStep(1);
          break;
        case "-":
        case "_":
          engine.zoomStep(-1);
          break;
        case "0":
          engine.fitAll();
          break;
        case "ArrowLeft":
          engine.panBy(-PAN_STEP, 0);
          break;
        case "ArrowRight":
          engine.panBy(PAN_STEP, 0);
          break;
        case "ArrowUp":
          engine.panBy(0, -PAN_STEP);
          break;
        case "ArrowDown":
          engine.panBy(0, PAN_STEP);
          break;
        case "b":
        case "B":
          if (!hasHoods) return; // nothing to draw in this world
          toggle("hoods");
          break;
        case "d":
        case "D":
          toggle("tilt");
          break;
        case "m":
        case "M":
          toggle("minimap");
          break;
        case "w":
        case "W":
          // the little person, picked up and put down in the middle of the map
          if (!world.walk || e.repeat) return;
          walkKeyRef.current();
          break;
        case "Escape":
          setQuery("");
          setArmed(null);
          engine.setPin(null);
          engine.releaseSight();
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [engine, hasHoods, walkingRef, setArmed, world]);

  const gradeMap = !walking && (lightMode !== "light" || weather.condition !== "clear");
  const tiltOn = prefs.tilt && prefs.tiltStrength > 0;
  const rootStyle = {
    "--tilt-blur": `${(1.5 + prefs.tiltStrength * 0.085).toFixed(2)}px`,
    "--tilt-reach": `${(20 + prefs.tiltStrength * 0.14).toFixed(1)}vh`,
  } as CSSProperties;
  const delay = (ms: number, from = -8) =>
    ({ "--sign-delay": `${ms}ms`, "--sign-from": `${from}px` }) as CSSProperties;

  return (
    <div
      className={cn("map-root", tiltOn && !walking && "tilt-on", walking && "walk-full")}
      data-city-light={gradeMap || undefined}
      data-walk-dragging={draggingWalker || undefined}
      style={rootStyle}
    >
      <canvas ref={canvasRef} className="map-tiles" tabIndex={0} aria-label={copy.mapLabel} />
      <canvas ref={windowsRef} className="map-windows" aria-hidden />
      {gradeMap && <CityLightFilter mode={lightMode} engine={engine} weather={weather.condition} />}
      {session && !walking && !draggingWalker && (
        <MapWeather condition={weather.condition} reduced={reducedMotion} />
      )}
      <div aria-hidden className="tilt-band" data-edge="top" data-depth="near" />
      <div aria-hidden className="tilt-band" data-edge="top" data-depth="far" />
      <div aria-hidden className="tilt-band" data-edge="bottom" data-depth="near" />
      <div aria-hidden className="tilt-band" data-edge="bottom" data-depth="far" />
      <canvas ref={marksRef} className="map-marks" aria-hidden />

      {!session && <Splash failed={failed} onRetry={retry} />}

      {/* the street walk, over the whole screen: the map waits underneath, still */}
      {session && walking && (
        <div className="walk-area">
          {street.Screen && street.screenProps ? (
            <street.Screen
              {...street.screenProps}
              lightMode={lightMode}
              weather={weather.condition}
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-sign p-4">
              <div className="sign flex flex-col items-center gap-3 px-5 py-4 text-sm">
                <p role="status" className="font-semibold">
                  {t.walk.loading}
                </p>
                {/* the walk's own keys are not there yet: the way back is */}
                <button
                  type="button"
                  onClick={street.leave}
                  className="h-8 rounded-full bg-sign-raised px-3.5 text-xs font-semibold hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-taxi focus-visible:outline-none"
                >
                  {t.walk.back}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {/* the credit stays, in the corner across from the walk's minimap */}
      {session && engine && walking && (
        <CreditStrip
          engine={engine}
          onAbout={() => setAboutOpen(true)}
          readout={false}
          className="fixed right-(--edge-r) bottom-(--edge-b)"
        />
      )}

      {session && engine && !walking && (
        <>
          {!draggingWalker && lit && litSight && !quizRound && (
            <SightSign
              engine={engine}
              sight={litSight}
              text={litText}
              pinned={lit.pinned}
              onClose={() => engine.releaseSight()}
            />
          )}
          {/* a round answered: the building's name goes up on it (the card holds the rest) */}
          {quiz.state.phase === "answered" && quiz.sight && (
            <SightSign
              engine={engine}
              sight={quiz.sight}
              text={undefined}
              pinned={false}
              onClose={() => {}}
            />
          )}
          {quiz.state.phase !== "off" && (
            <QuizCard
              state={quiz.state}
              sights={sightById}
              article={quizArticle}
              questions={quiz.questions}
              has={quiz.has}
              choice={quiz.choice}
              areaLabel={copy.borough}
              onChoice={quiz.setChoice}
              onStart={quiz.start}
              onPick={quiz.pick}
              onNext={quiz.next}
              onAgain={quiz.again}
              onChange={quiz.change}
              onStop={quiz.stop}
            />
          )}
          <SearchSign
            index={index}
            unavailable={placesFailed}
            query={query}
            onQueryChange={setQuery}
            onChoose={choosePlace}
            onClear={clearPin}
            onOpen={() => wantPlacesRef.current()}
            inputRef={searchRef}
            className="sign-in fixed top-(--edge-t) right-(--edge-r) left-(--edge-l) sm:right-auto sm:w-[25rem]"
            style={delay(60)}
          />
          {/* under the search sign, and clear of the tools that sit beside it on a narrow screen;
              the other places go up with the map's other signs and stay; the game's sign follows
              once the buildings are in, and steps aside while a game is on */}
          <div className="fixed top-[calc(var(--edge-t)+3.9375rem)] left-(--edge-l) z-[5] flex max-w-[calc(100vw-var(--edge-l)-var(--edge-r)-3.5rem)] flex-col items-start gap-2 sm:max-w-[25rem]">
            <ExploreBanner className="sign-in" style={delay(100)} />
            {world.quiz && sights.length > 0 && !quizOn && (
              <QuizBanner onStart={quiz.open} className="sign-in" style={delay(0)} />
            )}
          </div>
          <ToolColumn
            northDeg={session.manifest.northDeg}
            view={view}
            onTurn={world.turn ? turn : undefined}
            onZoomIn={() => engine.zoomStep(1)}
            onZoomOut={() => engine.zoomStep(-1)}
            onWholeMap={() => engine.fitAll()}
            onSearch={() => searchRef.current?.focus()}
            onShare={share}
            onAbout={() => setAboutOpen(true)}
            onDonate={
              takesDonations
                ? () => {
                    setDonateCity(null);
                    setDonateOpen(true);
                  }
                : undefined
            }
            settingsOpen={settingsOpen}
            onSettingsOpenChange={setSettingsOpen}
            settings={
              <SettingsPanel
                prefs={prefs}
                onChange={setPrefs}
                hoodLines={hasHoods}
                report={weather.report}
              />
            }
            person={
              street.canWalk ? (
                <WalkPerson
                  engine={engine}
                  version={street.version}
                  armed={street.armed}
                  onDraggingChange={setDraggingWalker}
                  onArmedChange={setArmed}
                  onDropAt={street.putDownAtScreen}
                  onCentre={street.putDownAtCentre}
                  canDraw={street.canDraw}
                />
              ) : undefined
            }
            className="sign-in fixed top-[calc(var(--edge-t)+3.9375rem)] right-(--edge-r) sm:top-(--edge-t)"
            style={delay(140)}
          />
          {prefs.minimap && (
            <Minimap
              engine={engine}
              compact={compact}
              className="sign-in fixed bottom-(--edge-b) left-(--edge-l)"
              style={delay(220, 8)}
            />
          )}
          <div className="pointer-events-none fixed right-(--edge-r) bottom-(--edge-b) z-10 flex flex-col items-end gap-1.5">
            {API_URL !== "" && !world.fictional && (
              <MapBenefactors
                world={world.id}
                hidden={draggingWalker || (quizOn && quizSheet)}
                onSupport={openCityDonation}
              />
            )}
            <CreditStrip
              engine={engine}
              onAbout={() => setAboutOpen(true)}
              className="sign-in pointer-events-auto"
              style={delay(300, 8)}
            />
          </div>
        </>
      )}

      <AboutDialog
        open={aboutOpen}
        onOpenChange={setAboutOpen}
        attribution={session?.manifest.attribution ?? []}
        hoodLines={hasHoods}
        canWalk={street.canWalk}
        onDonate={
          takesDonations
            ? () => {
                // one sign at a time: the donate sign takes the About sign's place
                setAboutOpen(false);
                setDonateCity(null);
                setDonateOpen(true);
              }
            : undefined
        }
        onBecome={takesDonations ? openCityDonation : undefined}
      />
      {takesDonations && (
        <DonateDialog open={donateOpen} onOpenChange={setDonateOpen} city={donateCity} />
      )}
      <LoadErrorDialog
        message={errorMessage}
        onDismiss={() => setErrorMessage(null)}
        onRetry={retry}
      />
    </div>
  );
}
