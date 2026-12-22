import type { Metadata } from "next";
import type { ReactNode } from "react";
import { preconnect } from "react-dom";
import { siteMetadata, SiteShell, siteViewport } from "@/components/site-shell";
import { DATA_CDN } from "@/map/cdn";
import { BASE_PATH, siteOf } from "@/site";
import { worldOf, WORLDS } from "@/worlds";

// The maps' build: one page per world, "/tinynyc/", each in its own language, colour and words.
// Everything under it reads its world from here (useSite, useWorld, currentWorld): there is no
// world for the build as a whole.
interface Props {
  params: Promise<{ world: string }>;
}

/** Every world there is, and no other address. */
export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(WORLDS).map((world) => ({ world }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, homeLocale, copy } = worldOf((await params).world);
  const words = copy[homeLocale];
  return siteMetadata(siteOf(id), {
    title: words.title,
    description: words.description,
    path: `${BASE_PATH}/${id}/`,
    cardPath: `${BASE_PATH}/${id}/og/${id}.jpg`,
    cardAlt: words.cardAlt,
  });
}

export const viewport = siteViewport;

export default async function WorldLayout({ children, params }: Props & { children: ReactNode }) {
  // the tiles come from there, by `fetch`: the connection is ready when the map asks
  if (DATA_CDN) preconnect(DATA_CDN, { crossOrigin: "anonymous" });
  return <SiteShell site={siteOf((await params).world)}>{children}</SiteShell>;
}
