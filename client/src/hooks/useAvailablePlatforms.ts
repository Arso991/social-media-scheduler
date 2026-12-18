import { useEffect, useState } from "react";
import api from "../api/axios";
import { PLATFORMS } from "../assets/assets";
import type { Account } from "../types/types";

// The networks a post can go to: the connected ones, plus `keep` (networks a
// post already has, shown so they can be taken off).
export const useAvailablePlatforms = (keep: string[] = []) => {
  const [connected, setConnected] = useState<string[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get<Account[]>("/api/accounts")
      .then(({ data }) => {
        if (cancelled) return;
        const ids = Array.isArray(data) ? data.filter((a) => a.status === "connected").map((a) => a.platform) : [];
        setConnected([...new Set(ids)]);
      })
      .catch(() => !cancelled && setConnected([]));
    return () => {
      cancelled = true;
    };
  }, []);

  const ids = connected ?? [];
  return {
    loaded: connected !== null,
    connected: ids,
    platforms: PLATFORMS.filter((p) => ids.includes(p.id) || keep.includes(p.id)),
  };
};
