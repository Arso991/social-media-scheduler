import { useEffect, useState } from "react";
import api from "../api/axios";
import type { Veille } from "../types/types";

export type VeilleStatus = "loading" | "noBusiness" | "pending" | "failed" | "ready" | "error";

// The week of the last veille the user opened (the "Nouvelle" tag)
export const SEEN_KEY = "veilleSeen";

const POLL_MS = 3000;
// About 3 minutes: the longest a generation takes when providers fall back
const MAX_POLLS = 60;
const MAX_ERRORS = 3;

// The week's veille. While it is being prepared the server is asked again
// every 3 seconds, and last week's veille (if any) is shown meanwhile.
export const useVeille = () => {
  const [state, setState] = useState<{ status: VeilleStatus; veille: Veille | null }>({
    status: "loading",
    veille: null,
  });

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let errors = 0;
    const ask = async (polls: number) => {
      try {
        const { data } = await api.get("/api/veille");
        if (stopped) return;
        errors = 0;
        const status: VeilleStatus = ["noBusiness", "pending", "failed", "ready"].includes(data?.status)
          ? data.status
          : "error";
        const veille: Veille | null = status === "ready" ? data : (data?.latest ?? null);
        if (status === "pending" && polls >= MAX_POLLS) {
          setState({ status: "failed", veille });
          return;
        }
        setState({ status, veille });
        if (status === "pending") timer = setTimeout(() => ask(polls + 1), POLL_MS);
      } catch {
        if (stopped) return;
        // A passing network error: ask again a few times before giving up
        if (++errors <= MAX_ERRORS && polls < MAX_POLLS) {
          timer = setTimeout(() => ask(polls + 1), POLL_MS);
          return;
        }
        setState((current) => ({ ...current, status: "error" }));
      }
    };
    ask(0);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  return state;
};
