"use client";

import { useEffect, useSyncExternalStore } from "react";

const storageKey = "sprintler-recent-spaces";
const changeEvent = "sprintler:recent-spaces";
export const recentSpaceLimit = 4;

function subscribe(notify: () => void) {
  window.addEventListener(changeEvent, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(changeEvent, notify);
    window.removeEventListener("storage", notify);
  };
}

function readRecentSpaces() {
  try {
    return localStorage.getItem(storageKey) ?? "";
  } catch {
    return "";
  }
}

export function useRecentSpaces(activeId?: string) {
  const snapshot = useSyncExternalStore(subscribe, readRecentSpaces, () => "");

  useEffect(() => {
    if (!activeId) return;
    const previous = readRecentSpaces();
    const next = [activeId, ...previous.split(",").filter((id) => id && id !== activeId)].slice(0, 40).join(",");
    if (next === previous) return;
    try {
      localStorage.setItem(storageKey, next);
      window.dispatchEvent(new Event(changeEvent));
    } catch {
      // The active space still appears when browser storage is unavailable.
    }
  }, [activeId]);

  return snapshot ? snapshot.split(",") : [];
}
