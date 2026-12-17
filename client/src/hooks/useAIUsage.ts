import { useEffect, useState } from "react";
import api from "../api/axios";
import type { AIUsage } from "../types/types";

const isCounter = (value: unknown) =>
  typeof (value as { used?: unknown })?.used === "number" &&
  typeof (value as { limit?: unknown })?.limit === "number";

// Anything else (an older server, an error page) shows no counter at all
const isUsage = (data: unknown): data is AIUsage =>
  isCounter((data as AIUsage)?.text) && isCounter((data as AIUsage)?.image);

// Today's AI quota for the user. Change `refreshKey` to read it again after
// an AI request. Informational only: the server enforces the limit anyway.
export const useAIUsage = (refreshKey = 0) => {
  const [usage, setUsage] = useState<AIUsage | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get<AIUsage>("/api/usage")
      .then(({ data }) => !cancelled && setUsage(isUsage(data) ? data : null))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return usage;
};

export const isExhausted = (usage: AIUsage | null, kind: "text" | "image") =>
  Boolean(usage && usage[kind].used >= usage[kind].limit);
