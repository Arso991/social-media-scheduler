import { useSyncExternalStore } from "react";

// Follows a CSS media query. Where matchMedia is missing (tests), `fallback` is used.
export const useMediaQuery = (query: string, fallback = false) =>
  useSyncExternalStore(
    (onChange) => {
      if (typeof window.matchMedia !== "function") return () => {};
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () =>
      typeof window.matchMedia === "function" ? window.matchMedia(query).matches : fallback,
    () => fallback,
  );
