import { describe, expect, it, vi } from "vitest";
import { createDataFetch } from "../cdn";

const CDN = "https://cdn.example.com";
const TILE = "/tinynyc/data/tiles/0/1_2.webp?v=b1";
const OTHER = "/tinynyc/data/tiles/0/1_3.webp?v=b1";

type Answer = number | "fails" | "hangs";

/** A `fetch` that answers as told, by host, and remembers what it was asked. */
function web(answers: { cdn: Answer; site: Answer }) {
  const asked: string[] = [];
  const fetcher = vi.fn((url: string, init?: RequestInit): Promise<Response> => {
    asked.push(url);
    const answer = answers[url.startsWith(CDN) ? "cdn" : "site"];
    if (answer === "fails") return Promise.reject(new TypeError("Failed to fetch"));
    if (answer === "hangs")
      return new Promise((_, reject) =>
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)),
      );
    return Promise.resolve(new Response(null, { status: answer }));
  });
  return { asked, answers, fetcher };
}

describe("the map data's downloads", () => {
  it("are the site's own without a network", async () => {
    const { asked, fetcher } = web({ cdn: 200, site: 200 });
    await createDataFetch("", fetcher)(TILE);
    expect(asked).toEqual([TILE]);
  });

  it("ask the network for what has a version, at the same path", async () => {
    const { asked, fetcher } = web({ cdn: 200, site: 200 });
    const get = createDataFetch(CDN, fetcher);
    expect((await get(TILE)).ok).toBe(true);
    await get(OTHER);
    expect(asked).toEqual([CDN + TILE, CDN + OTHER]);
  });

  it("never ask it for a manifest, which says which version is current", async () => {
    const { asked, fetcher } = web({ cdn: 200, site: 200 });
    const get = createDataFetch(CDN, fetcher);
    await get("/tinynyc/data/manifest.json", { cache: "no-cache" });
    await get("/tinynyc/data/grid/manifest.json");
    await get("https://elsewhere.example.com/file?v=1");
    expect(asked.some((url) => url.startsWith(CDN))).toBe(false);
  });

  it.each<Answer>(["fails", 403, 404, 500])(
    "come from the site when the network answers %s, and from then on",
    async (cdn) => {
      const { asked, fetcher } = web({ cdn, site: 200 });
      const get = createDataFetch(CDN, fetcher);
      expect((await get(TILE)).status).toBe(200);
      expect((await get(OTHER)).status).toBe(200);
      expect(asked).toEqual([CDN + TILE, TILE, OTHER]);
    },
  );

  it("do not wait for a network that never answers", async () => {
    const { asked, fetcher } = web({ cdn: "hangs", site: 200 });
    expect((await createDataFetch(CDN, fetcher, 10)(TILE)).ok).toBe(true);
    expect(asked).toEqual([CDN + TILE, TILE]);
  });

  it("keep the network when the site has no such file either, or cannot be reached", async () => {
    const both = web({ cdn: 404, site: 404 });
    const get = createDataFetch(CDN, both.fetcher);
    expect((await get("/tinyrao/data/sights.json?v=1")).status).toBe(404);
    both.answers.cdn = "fails";
    both.answers.site = "fails";
    await expect(get(TILE)).rejects.toThrow("Failed to fetch");
    both.answers.cdn = 200;
    await get(TILE);
    expect(both.asked.at(-1)).toBe(CDN + TILE);
  });

  it("stop when they are cancelled, without asking the site", async () => {
    const { asked, fetcher } = web({ cdn: "hangs", site: 200 });
    const get = createDataFetch(CDN, fetcher);
    const abort = new AbortController();
    const cancelled = get(TILE, { signal: abort.signal });
    abort.abort();
    await expect(cancelled).rejects.toThrow();
    await expect(get(OTHER, { signal: abort.signal })).rejects.toThrow();
    expect(asked).toEqual([CDN + TILE]);
  });
});
