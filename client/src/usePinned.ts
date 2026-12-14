import { useEffect, useState } from "react";

// Pinned (favorite) symbols, saved in the browser's localStorage so they
// survive a page refresh or closing the browser.

const STORAGE_KEY = "screener.pinned";

/**
 * Reads the saved value. localStorage only stores text, and it could be
 * missing or broken (e.g. edited by hand), so anything odd becomes an empty set.
 */
export function parsePinned(text: string | null): Set<string> {
  if (text === null) return new Set();
  try {
    const data: unknown = JSON.parse(text);
    if (!Array.isArray(data)) return new Set();
    const items: unknown[] = data;
    return new Set(
      items.filter((item): item is string => typeof item === "string"),
    );
  } catch {
    return new Set();
  }
}

export function usePinned(): {
  pinned: ReadonlySet<string>;
  togglePin: (symbol: string) => void;
} {
  // The function form runs only once, on the first render.
  const [pinned, setPinned] = useState<ReadonlySet<string>>(() =>
    parsePinned(window.localStorage.getItem(STORAGE_KEY)),
  );

  // Save whenever the pinned set changes.
  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...pinned]));
  }, [pinned]);

  function togglePin(symbol: string): void {
    setPinned((current) => {
      const next = new Set(current);
      if (next.has(symbol)) next.delete(symbol);
      else next.add(symbol);
      return next;
    });
  }

  return { pinned, togglePin };
}
