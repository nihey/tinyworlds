import { prefsStore } from "@/lib/prefs";
import { currentSite } from "@/worlds/current";
import { en } from "./en";
import { esES } from "./es-ES";
import { resolveLocale, type Locale } from "./locale";
import { ptBR } from "./pt-BR";
import type { Strings } from "./types";

export {
  DEFAULT_LOCALE,
  isLocale,
  LOCALE_NAMES,
  LOCALES,
  ogLocale,
  resolveLocale,
  type Locale,
  type LocalePref,
} from "./locale";
export type { Strings } from "./types";

export const DICTIONARIES: Record<Locale, Strings> = { "en-US": en, "pt-BR": ptBR, "es-ES": esES };

/**
 * The visitor's language, as an external store for React. The page is prerendered in the site's
 * home language, which is also what hydration sees (`useLocale()`); once running, the browser's own answer takes
 * over: the language chosen in the settings, or else the first of the browser's that we speak.
 */
export const localeStore = {
  subscribe(listener: () => void): () => void {
    const off = prefsStore.subscribe(listener);
    window.addEventListener("languagechange", listener);
    return () => {
      off();
      window.removeEventListener("languagechange", listener);
    };
  },
  getSnapshot(): Locale {
    const chosen = prefsStore.getSnapshot().lang;
    return chosen === "auto" ? resolveLocale(navigator.languages) : chosen;
  },
};

/** The language right now, for code that is not a component (errors thrown while loading). */
export function activeLocale(): Locale {
  return typeof window === "undefined" ? currentSite().homeLocale : localeStore.getSnapshot();
}

/** The interface's words right now, for code that is not a component. Components use `useI18n()`. */
export function activeStrings(): Strings {
  return DICTIONARIES[activeLocale()];
}
