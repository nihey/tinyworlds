import type { Metadata, Viewport } from "next";
import { preload } from "react-dom";
import { Archivo, Tiny5 } from "next/font/google";
import type { ReactNode } from "react";
import { Analytics } from "@/components/analytics";
import { SiteProvider } from "@/components/site-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ogLocale } from "@/i18n/locale";
import { fontPreloads } from "@/lib/font-preloads";
import { prefsKey } from "@/lib/prefs";
import type { Site } from "@/site";
import "@/app/globals.css";

// What every page of the site has around it, whichever build it is of: the front page's layout
// (app/layout.home.tsx) and the maps' (app/[world]/layout.map.tsx) are this, each with its own
// site and words.

// Weights only: nothing sets the width (font-stretch), and its axis doubled the file. Not
// preloaded: the text has a fallback of the same measure until it comes, and on a slow
// connection it would only hold up the stylesheet and the hero's picture.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  preload: false,
});

// The wordmark's pixel font: a few kB, preloaded (lib/font-preloads.ts), so the wordmark at the
// top of every page is drawn in it from the first paint rather than flashing in a fallback.
const tiny5 = Tiny5({
  variable: "--font-tiny5",
  subsets: ["latin"],
  weight: "400",
});

// The tab icon: a little skyline with one tower lit in the world's colour.
const icon = (color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges"><rect width="16" height="16" rx="3" fill="#15171a"/><rect x="3" y="8" width="2" height="5" fill="#f4f2ec"/><rect x="6" y="5" width="2" height="8" fill="#f4f2ec"/><rect x="9" y="3" width="2" height="10" fill="${color}"/><rect x="12" y="7" width="1" height="6" fill="#f4f2ec"/></svg>`;

const trimmed = (value: string | undefined) => (value ?? "").trim().replace(/\/+$/, "");
const siteUrl = trimmed(process.env.NEXT_PUBLIC_SITE_URL);

/** What a page says of itself in its HTML, in its site's home language. */
export interface PageWords {
  title: string;
  description: string;
  /** its address on the site, from the root: "/tinynyc/" */
  path: string;
  /** its share card, the same way: "/tinynyc/og/tinynyc.jpg" */
  cardPath: string;
  cardAlt: string;
}

/**
 * What is baked into the HTML (title, description, share card, `<html lang>`) is in the site's
 * home language: crawlers and link previews do not run the page. Visitors get their own language
 * once it is running (useI18n), and the page then retitles the document to match.
 *
 * Share cards need absolute URLs, and Next does not put the base path into metadata URLs, so
 * they are built here. Without NEXT_PUBLIC_SITE_URL (local dev) the card is text only.
 */
export function siteMetadata(site: Site, page: PageWords): Metadata {
  const pageUrl = siteUrl ? `${siteUrl}${page.path}` : undefined;
  const card = siteUrl
    ? { url: `${siteUrl}${page.cardPath}`, width: 1200, height: 630, alt: page.cardAlt }
    : undefined;
  return {
    metadataBase: siteUrl ? new URL(siteUrl) : undefined,
    title: page.title,
    description: page.description,
    icons: {
      icon: {
        url: `data:image/svg+xml,${encodeURIComponent(icon(site.accent.color))}`,
        type: "image/svg+xml",
      },
    },
    alternates: pageUrl ? { canonical: pageUrl } : undefined,
    openGraph: {
      type: "website",
      siteName: site.name,
      title: page.title,
      description: page.description,
      locale: ogLocale(site.homeLocale),
      url: pageUrl,
      images: card ? [{ ...card, type: "image/jpeg" }] : undefined,
    },
    twitter: {
      card: card ? "summary_large_image" : "summary",
      title: page.title,
      description: page.description,
      images: card ? [{ url: card.url, alt: card.alt }] : undefined,
    },
  };
}

export const siteViewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e9e6df" },
    { media: "(prefers-color-scheme: dark)", color: "#101214" },
  ],
};

// Runs before first paint so a visitor who chose dusk (or whose system is dark) never sees a
// flash of daylight. useTheme keeps the class in sync afterwards.
const themeScript = (siteId: string) =>
  `(function(){try{var t="system";try{var p=JSON.parse(localStorage.getItem(${JSON.stringify(
    prefsKey(siteId),
  )})||"{}");if(p.theme==="light"||p.theme==="dark")t=p.theme}catch(e){}if(t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dusk")}catch(e){}})()`;

/** Where this build's own files are served from: "/maps" for the maps', the base path otherwise (next.config.ts). */
const ASSETS = trimmed(process.env.NEXT_PUBLIC_ASSETS);

export function SiteShell({ site, children }: { site: Site; children: ReactNode }) {
  // the fonts, asked for with the page rather than once the stylesheet is read: next/font does
  // not write these for our pages (lib/font-preloads.ts)
  for (const file of fontPreloads())
    preload(`${ASSETS}/_next/${file}`, {
      as: "font",
      type: "font/woff2",
      crossOrigin: "anonymous",
    });
  // The brand colour is the one thing a world changes about the look: it overrides the
  // stylesheet's default (--taxi) on <html>, and everything that is "on" follows.
  const accent = {
    "--taxi": site.accent.color,
    "--taxi-ink": site.accent.ink,
  } as React.CSSProperties;
  return (
    <html
      lang={site.homeLocale}
      data-world={site.id}
      className={`${archivo.variable} ${tiny5.variable}`}
      style={accent}
      suppressHydrationWarning
    >
      {/* eslint-disable-next-line @next/next/no-head-element -- both root layouts are this one */}
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript(site.id) }} />
      </head>
      <body>
        <SiteProvider id={site.id}>
          <TooltipProvider delayDuration={350}>{children}</TooltipProvider>
          <Toaster position="bottom-center" />
          <Analytics />
        </SiteProvider>
      </body>
    </html>
  );
}
