/**
 * The map data's downloads. With a content delivery network in the build (`NEXT_PUBLIC_DATA_CDN`,
 * its origin: "https://cdn.example.com"), whatever carries a version (`?v=`: tiles, indexes, the
 * walk's squares) is asked of it first, at the same path as on the site. The manifests carry
 * none, since they say which version is current, and are always the site's own.
 *
 * The site has every file too, so a visitor never depends on the network: what it does not give
 * (it is down, blocked, slow to answer or set up wrong) comes from the site, and once the site
 * has given a file the network could not, the page stops asking the network.
 */

/** The network's origin, or "" when the build names none. */
export const DATA_CDN = (process.env.NEXT_PUBLIC_DATA_CDN ?? "").trim().replace(/\/+$/, "");

/** How long the network has to begin its answer, in ms: some places block one by never answering. */
const ANSWER_MS = 5000;

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** An address on the site itself ("/tinynyc/data/…") that names its version. */
const VERSIONED = /^\/(?!\/)[^?#]*\?v=[^&]/;

export function createDataFetch(
  cdn: string,
  fetcher: Fetch = (url, init) => fetch(url, init),
  answerMs = ANSWER_MS,
): Fetch {
  let given = cdn !== "";

  /** The network's answer, or null when it has none worth using. */
  const ask = async (url: string, init?: RequestInit): Promise<Response | null> => {
    const abort = new AbortController();
    // the caller's own cancelling reaches the download too, its body included
    init?.signal?.addEventListener("abort", () => abort.abort(), { once: true });
    const late = setTimeout(() => abort.abort(), answerMs);
    try {
      const res = await fetcher(cdn + url, { ...init, signal: abort.signal });
      return res.ok ? res : null;
    } catch {
      return null;
    } finally {
      clearTimeout(late);
    }
  };

  return async (url, init) => {
    if (!given || !VERSIONED.test(url)) return fetcher(url, init);
    init?.signal?.throwIfAborted();
    const answer = await ask(url, init);
    if (answer) return answer;
    init?.signal?.throwIfAborted();
    const own = await fetcher(url, init);
    if (own.ok) given = false;
    return own;
  };
}

/** `fetch` for a file of a world's data folder (`dataUrl`, `worldDataUrl`). */
export const fetchData: Fetch = createDataFetch(DATA_CDN);
