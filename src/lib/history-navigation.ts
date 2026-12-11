type BrowserNavigation = {
  currentEntry: NavigationHistoryEntry | null;
  entries(): NavigationHistoryEntry[];
};

export function returnToHistoryEntry(href: string, canSkip?: (url: URL) => boolean) {
  const navigation = (window as Window & { navigation?: BrowserNavigation }).navigation;
  if (!navigation) return false;
  const current = navigation.currentEntry?.index;
  if (current === undefined || current < 1) return false;

  const target = new URL(href, window.location.href);
  target.searchParams.sort();
  const entries = navigation.entries();
  for (let index = current - 1; index >= 0; index--) {
    const entry = entries[index];
    if (!entry?.url || !entry.sameDocument) break;
    const url = new URL(entry.url);
    url.searchParams.sort();
    if (url.href === target.href) {
      window.history.go(index - current);
      return true;
    }
    if (!canSkip?.(url)) break;
  }
  return false;
}
