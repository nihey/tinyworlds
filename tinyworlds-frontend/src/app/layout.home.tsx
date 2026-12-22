import type { ReactNode } from "react";
import { siteMetadata, SiteShell, siteViewport } from "@/components/site-shell";
import { DICTIONARIES } from "@/i18n";
import { BASE_PATH, HOME_CARD_PATH, HOME_SITE } from "@/site";

// The front page's build: the page that lists the worlds, and the pages beside it. It is about
// all of them, and has a share card of its own: several cities side by side under the site's name.
const words = DICTIONARIES[HOME_SITE.homeLocale].home;

export const metadata = siteMetadata(HOME_SITE, {
  title: words.title,
  description: words.description,
  path: `${BASE_PATH}/`,
  cardPath: HOME_CARD_PATH,
  cardAlt: words.cardAlt,
});

export const viewport = siteViewport;

export default function RootLayout({ children }: { children: ReactNode }) {
  return <SiteShell site={HOME_SITE}>{children}</SiteShell>;
}
