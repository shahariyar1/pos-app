import type { Cache, State } from "swr";

const STORAGE_PREFIX = "memo-pos:swr:v1:";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Persist owner API responses locally so the POS can paint its last loaded
 * data immediately after the browser/app is reopened.
 */
class PersistentSWRCache extends Map<string, State<any, any>> implements Cache<any> {
  constructor() {
    super();
    if (typeof window === "undefined") return;

    try {
      const keys = Object.keys(localStorage).filter((key) => key.startsWith(STORAGE_PREFIX));
      for (const storageKey of keys) {
        const apiKey = storageKey.slice(STORAGE_PREFIX.length);
        try {
          const saved = JSON.parse(localStorage.getItem(storageKey) || "null") as {
            savedAt?: number;
            value?: unknown;
          } | null;
          if (!saved || !saved.savedAt || Date.now() - saved.savedAt > MAX_AGE_MS || !saved.value) {
            localStorage.removeItem(storageKey);
            continue;
          }
          super.set(apiKey, saved.value);
        } catch {
          localStorage.removeItem(storageKey);
        }
      }
    } catch {
      // Storage may be unavailable in private browsing or restricted contexts.
    }
  }

  override set(key: string, value: State<any, any>) {
    super.set(key, value);
    if (typeof window === "undefined" || !key.startsWith("/api/")) return this;
    if (key.startsWith("/api/auth/") || key.startsWith("/api/portal/") || key === "/api/owner/badges") return this;

    try {
      const serialized = JSON.stringify({ savedAt: Date.now(), value });
      // Avoid filling the device's local storage with a single large response.
      if (serialized.length < 1_000_000) {
        localStorage.setItem(STORAGE_PREFIX + key, serialized);
      }
    } catch {
      // The in-memory SWR cache remains usable if local storage is full.
    }
    return this;
  }

  override delete(key: string) {
    super.delete(key);
    if (typeof window !== "undefined") {
      try { localStorage.removeItem(STORAGE_PREFIX + key); } catch { /* ignore */ }
    }
    return true;
  }

  override clear() {
    super.clear();
    if (typeof window !== "undefined") {
      try {
        for (const key of Object.keys(localStorage)) {
          if (key.startsWith(STORAGE_PREFIX)) localStorage.removeItem(key);
        }
      } catch { /* ignore */ }
    }
  }
}

export const createPersistentSWRCache = () => new PersistentSWRCache();

export function clearPersistentSWRCache() {
  if (typeof window === "undefined") return;
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(STORAGE_PREFIX)) localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage cleanup errors; logout still proceeds.
  }
}
