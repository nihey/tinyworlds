"use client";

import { useSyncExternalStore } from "react";
import { useWorld } from "@/components/site-provider";
import { defaultPrefs, prefsStore, type Prefs } from "@/lib/prefs";

export function usePrefs(): [Prefs, (patch: Partial<Prefs>) => void] {
  const world = useWorld();
  const prefs = useSyncExternalStore(prefsStore.subscribe, prefsStore.getSnapshot, () =>
    defaultPrefs(world),
  );
  return [prefs, prefsStore.set];
}
