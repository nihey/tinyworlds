import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  dataUrl,
  loadSights,
  loadSightTexts,
  parseFlights,
  resolveDataBase,
  setMapView,
  viewDataBase,
  worldDataUrl,
} from "../data";
import { parseManifest } from "../manifest";
import { openPage } from "@/worlds/__tests__/open-page";

describe("loading the sights", () => {
  beforeEach(() => openPage("tinynyc"));
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const answer = (status: number, body: unknown) =>
    vi.fn(async (url: string) => {
      void url;
      return new Response(JSON.stringify(body), { status });
    });

  it("reads a data set without sights as none", async () => {
    vi.stubGlobal("fetch", answer(404, {}));
    await expect(loadSights("b1")).resolves.toEqual([]);
    await expect(loadSightTexts("b1", "pt-BR")).resolves.toEqual({});
  });

  it("asks for the language's own file, with the build id", async () => {
    const fetchMock = answer(200, {});
    vi.stubGlobal("fetch", fetchMock);
    await loadSightTexts("b7", "es-ES");
    expect(fetchMock.mock.calls[0][0]).toBe("/data/tinynyc/sights.es-ES.json?v=b7");
  });
});

describe("resolveDataBase", () => {
  it("defaults to the world's folder under the base path", () => {
    expect(resolveDataBase({ world: "tinynyc" })).toBe("/data/tinynyc");
    expect(resolveDataBase({ world: "tinyrao", basePath: "/sub/" })).toBe("/sub/data/tinyrao");
    expect(resolveDataBase({ world: "tinyrao", dataBase: "  " })).toBe("/data/tinyrao");
  });

  it("lets NEXT_PUBLIC_DATA_BASE put the data anywhere", () => {
    expect(
      resolveDataBase({ world: "tinyrao", basePath: "/sub", dataBase: "/{world}/data/" }),
    ).toBe("/tinyrao/data");
    expect(
      resolveDataBase({ world: "tinyvlc", dataBase: "https://cdn.example.com/{world}/data" }),
    ).toBe("https://cdn.example.com/tinyvlc/data");
  });
});

describe("dataUrl", () => {
  beforeEach(() => openPage("tinynyc"));
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sits in the data folder and carries the build id", () => {
    expect(dataUrl("tiles/2/3_4.webp", "b17", "/tinynyc/data")).toBe(
      "/tinynyc/data/tiles/2/3_4.webp?v=b17",
    );
    expect(dataUrl("/places.json", "a b", "/data/tinynyc")).toBe(
      "/data/tinynyc/places.json?v=a%20b",
    );
  });

  it("uses the open page's world's folder by default", () => {
    expect(dataUrl("manifest.json")).toBe("/data/tinynyc/manifest.json");
    openPage("tinyrao");
    expect(dataUrl("manifest.json")).toBe("/data/tinyrao/manifest.json");
  });

  it("keeps the world's own folder for the street walk, whichever way the map is turned", () => {
    try {
      setMapView("grid");
      expect(worldDataUrl("walk/walk.json", "w1")).toBe("/data/tinynyc/walk/walk.json?v=w1");
      expect(worldDataUrl("manifest.json")).toBe("/data/tinynyc/manifest.json");
    } finally {
      setMapView("north");
    }
  });

  it("never turns a world drawn one way", () => {
    try {
      openPage("tinywesteros");
      setMapView("grid");
      expect(dataUrl("manifest.json")).toBe("/data/tinywesteros/manifest.json");
    } finally {
      setMapView("north");
    }
  });

  it("follows the view the map is turned to", () => {
    try {
      setMapView("grid");
      expect(dataUrl("manifest.json")).toBe("/data/tinynyc/grid/manifest.json");
      expect(dataUrl("tiles/0/1_2.webp", "b1")).toBe("/data/tinynyc/grid/tiles/0/1_2.webp?v=b1");
      setMapView("north");
      expect(dataUrl("manifest.json")).toBe("/data/tinynyc/manifest.json");
    } finally {
      setMapView("north");
    }
  });
});

describe("viewDataBase", () => {
  it("is the world's own folder north up, and the grid set inside it turned", () => {
    expect(viewDataBase("/tinynyc/data", "north", "grid")).toBe("/tinynyc/data");
    expect(viewDataBase("/tinynyc/data", "grid", "grid")).toBe("/tinynyc/data/grid");
  });

  it("stays in the world's folder for a world drawn one way only", () => {
    expect(viewDataBase("/tinywesteros/data", "grid", undefined)).toBe("/tinywesteros/data");
  });
});

describe("parseFlights", () => {
  const path = [-47.8, -21.1, 300, -47.77, -21.13, 0];

  it("treats a file without flights as having none", () => {
    expect(parseFlights(undefined)).toEqual([]);
    expect(parseFlights("nope")).toEqual([]);
  });

  it("keeps what can be flown and drops the rest", () => {
    const flights = parseFlights([
      { kind: "plane", path, loop: false, speed: 80, pause: 12 },
      { kind: "helicopter", path, loop: true },
      { kind: "zeppelin", path, loop: true },
      { kind: "plane", path: [1, 2, 3], loop: false },
      { kind: "plane", path: [1, 2, 3, 4, 5], loop: false },
      { kind: "plane", path: [1, 2, 3, 4, "5", 6], loop: false },
      null,
    ]);
    expect(flights).toEqual([
      { kind: "plane", path, loop: false, speed: 80, pause: 12 },
      { kind: "helicopter", path, loop: true, speed: undefined, pause: undefined },
    ]);
  });

  it("ignores a speed or pause that makes no sense", () => {
    const [flight] = parseFlights([{ kind: "plane", path, loop: "yes", speed: -3, pause: -1 }]);
    expect(flight).toEqual({
      kind: "plane",
      path,
      loop: false,
      speed: undefined,
      pause: undefined,
    });
  });
});

const valid = {
  name: "tinynyc",
  build: "t1",
  tileSize: 512,
  origin: { x: 0, y: 0 },
  levels: [
    { z: 1, cols: 1, rows: 1, tiles: "AQ==" },
    { z: 0, cols: 2, rows: 2, tiles: "Dw==" },
  ],
  bounds: { minX: 0, minY: 0, maxX: 1024, maxY: 1024 },
  start: { lon: -73.98, lat: 40.75, scale: 1 },
  maxScale: 3,
  northDeg: 30,
  geo: { lon0: -73.98, lat0: 40.75, betaDeg: 28.9, k: 2, kz: 2.45 },
  overview: { src: "overview.webp", width: 256, height: 256 },
  attribution: ["© OpenStreetMap contributors"],
};

describe("parseManifest", () => {
  it("accepts a manifest and sorts its levels finest first", () => {
    const m = parseManifest(valid);
    expect(m.levels.map((l) => l.z)).toEqual([0, 1]);
    expect(m.attribution).toEqual(["© OpenStreetMap contributors"]);
  });

  it("names what is wrong with a broken one", () => {
    expect(() => parseManifest(null)).toThrow(/not an object/);
    expect(() => parseManifest({ ...valid, tileSize: 0 })).toThrow(/tileSize/);
    expect(() => parseManifest({ ...valid, levels: [] })).toThrow(/levels/);
    expect(() =>
      parseManifest({ ...valid, bounds: { minX: 5, minY: 0, maxX: 5, maxY: 9 } }),
    ).toThrow(/bounds/);
    expect(() => parseManifest({ ...valid, geo: { ...valid.geo, k: 0 } })).toThrow(/geo/);
    expect(() => parseManifest({ ...valid, start: {} })).toThrow(/start/);
  });

  it("versions the indexes on their own when it says so, else with the tiles", () => {
    expect(parseManifest({ ...valid, build: "t1" }).indexes).toBe("t1");
    expect(parseManifest({ ...valid, build: "t1", indexes: "i2" }).indexes).toBe("i2");
    expect(parseManifest({ ...valid, build: "t1", indexes: "" }).indexes).toBe("t1");
    expect(parseManifest({ ...valid, build: "t1", indexes: 7 }).indexes).toBe("t1");
  });

  it("names the street walk's version only when the data has one", () => {
    expect(parseManifest({ ...valid, walk: "dd51cc933381" }).walk).toBe("dd51cc933381");
    expect(parseManifest(valid).walk).toBeUndefined();
    expect(parseManifest({ ...valid, walk: "" }).walk).toBeUndefined();
    expect(parseManifest({ ...valid, walk: 3 }).walk).toBeUndefined();
  });
});
