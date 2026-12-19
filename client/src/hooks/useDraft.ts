import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { DRAFT_PREFIX as PREFIX } from "../utils/drafts";

const read = (storageKey: string | null): string | null => {
  if (!storageKey) return null;
  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
};

const parse = <T,>(stored: string | null, initial: T): T => {
  if (stored === null) return initial;
  try {
    return JSON.parse(stored) as T;
  } catch {
    return initial;
  }
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// A form value kept in the browser for the signed-in user, so a reload or a
// lost connection does not lose what was typed. Cleared once it is sent.
// The fourth value says a draft was given back when the form opened. When
// the key changes, the draft of the new key is read.
export const useDraft = <T,>(key: string, initial: T) => {
  const { user } = useAuth();
  const storageKey = user?._id ? `${PREFIX}${user._id}:${key}` : null;
  const load = (k: string | null) => {
    const stored = read(k);
    const value = parse(stored, initial);
    return { key: k, value, restored: stored !== null && !same(value, initial) };
  };
  const [opening, setOpening] = useState(() => load(storageKey));
  const [value, setValue] = useState<T>(opening.value);
  // Another key (e.g. another generation opened): its own draft comes back
  if (opening.key !== storageKey) {
    const next = load(storageKey);
    setOpening(next);
    setValue(next.value);
  }

  useEffect(() => {
    if (!storageKey) return;
    try {
      if (same(value, initial)) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify(value));
    } catch {
      // Storage full or refused: the form still works, without the backup
    }
    // `initial` is a starting value, not a dependency
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, value]);

  const clear = useCallback(() => setValue(initial), [initial]);
  return [value, setValue, clear, opening.restored] as const;
};

// Forgets every draft of one form (keys starting with `prefix`), for when it
// is sent or given up. Call it before the form closes.
export const useClearDrafts = () => {
  const userId = useAuth().user?._id;
  return useCallback(
    (prefix: string) => {
      if (!userId) return;
      const start = `${PREFIX}${userId}:${prefix}`;
      Object.keys(localStorage)
        .filter((k) => k.startsWith(start))
        .forEach((k) => localStorage.removeItem(k));
    },
    [userId],
  );
};
