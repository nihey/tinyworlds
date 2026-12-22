"use client";

import { createContext, use, type ReactNode } from "react";
import { siteOf, type Site } from "@/site";
import { worldOf, type World } from "@/worlds";

const SiteContext = createContext<string | null>(null);

/** Says which site a page is of: a world's id, or `HOME`. Every page's layout wraps it in one. */
export function SiteProvider({ id, children }: { id: string; children: ReactNode }) {
  return <SiteContext value={id}>{children}</SiteContext>;
}

/** What this page is: its id, its name on the sign, its home language, its colour. */
export function useSite(): Site {
  const id = use(SiteContext);
  if (id === null) throw new Error("useSite() outside a SiteProvider");
  return siteOf(id);
}

/** The world this map is of (on the front page's pages, the default one, which nothing shows). */
export function useWorld(): World {
  return worldOf(useSite().id);
}
