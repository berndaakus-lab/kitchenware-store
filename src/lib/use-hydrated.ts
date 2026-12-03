"use client";

import { useSyncExternalStore } from "react";

/** False on the server and during hydration, true afterwards. Avoids flashing an empty cart. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
