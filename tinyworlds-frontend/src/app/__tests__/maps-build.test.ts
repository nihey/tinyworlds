import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { siteOf } from "@/site";
import { WORLDS } from "@/worlds";

/**
 * Reads the maps' build itself: every page has its own world's words baked in, not another's.
 * It runs after a build, on its own: `npm run check-maps` (`MAPS_OUT` is the folder to read).
 */
const out = process.env.MAPS_OUT ?? "";

const decode = (html: string) =>
  html
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");

describe.skipIf(!out)("the maps' build", () => {
  it.each(Object.values(WORLDS))("$id's page is its own", ({ id, homeLocale, copy, accent }) => {
    const html = readFileSync(path.join(out, id, "index.html"), "utf8");
    const words = copy[homeLocale];
    const meta = (name: string) =>
      decode(
        new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`).exec(html)?.[1] ?? "",
      );
    expect(/<html[^>]*>/.exec(html)?.[0]).toContain(`lang="${homeLocale}" data-world="${id}"`);
    expect(/<html[^>]*>/.exec(html)?.[0]).toContain(`--taxi:${accent.color}`);
    expect(decode(/<title>([^<]*)/.exec(html)?.[1] ?? "")).toBe(words.title);
    expect(meta("description")).toBe(words.description);
    expect(meta("og:site_name")).toBe(siteOf(id).name);
    expect(html).toContain(`localStorage.getItem("${id}.prefs")`);
    // with a site address in the build: its own page and its own share card
    const image = meta("og:image");
    if (image) {
      expect(image).toMatch(new RegExp(`/${id}/og/${id}\\.jpg$`));
      expect(/<link rel="canonical" href="([^"]*)"/.exec(html)?.[1]).toMatch(
        new RegExp(`/${id}/$`),
      );
    }
  });

  it("asks for its scripts and fonts in the maps' own folder, and has them all", () => {
    const html = readFileSync(path.join(out, "tinynyc", "index.html"), "utf8");
    const files = new Set(
      [...html.matchAll(/(?:src|href)="([^"]*\/_next\/[^"]*)"/g)].map((m) => m[1]),
    );
    expect(files.size).toBeGreaterThan(5);
    for (const file of files) {
      expect(file).toMatch(/\/maps\/_next\//);
      expect(existsSync(path.join(out, file.replace(/^.*\/maps\//, "")))).toBe(true);
    }
    expect([...files].some((file) => file.endsWith(".woff2"))).toBe(true);
  });
});
