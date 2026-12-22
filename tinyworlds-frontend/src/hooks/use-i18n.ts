"use client";

import { useSyncExternalStore } from "react";
import { useSite, useWorld } from "@/components/site-provider";
import { DICTIONARIES, localeStore, type Locale, type Strings } from "@/i18n";
import type { WorldCopy } from "@/worlds";

/** The visitor's language. The world's home language while prerendering and hydrating. */
export function useLocale(): Locale {
  const { homeLocale } = useSite();
  return useSyncExternalStore(localeStore.subscribe, localeStore.getSnapshot, () => homeLocale);
}

export interface I18n {
  locale: Locale;
  /** the interface's words */
  t: Strings;
  /** this world's own words: its name, its About text */
  copy: WorldCopy;
}

/** Everything a component says, in the visitor's language. Components never hard-code text. */
export function useI18n(): I18n {
  const locale = useLocale();
  const world = useWorld();
  return { locale, t: DICTIONARIES[locale], copy: world.copy[locale] };
}
