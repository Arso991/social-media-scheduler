import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import type { AIUsage } from "../types/types";
import { formatTime } from "../i18n/format";
import { isExhausted } from "../hooks/useAIUsage";

interface AIQuotaProps {
  usage: AIUsage | null;
  kinds: ("text" | "image")[];
}

// What is left of today's AI quota, e.g. "17 rédactions IA restantes aujourd'hui sur 20"
const AIQuota = ({ usage, kinds }: AIQuotaProps) => {
  const { t } = useTranslation();
  if (!usage) return null;
  const time = formatTime(usage.resetsAt);

  return (
    <p className="text-xs text-slate-400" aria-live="polite">
      {kinds.map((kind, i) => {
        const { used, limit } = usage[kind];
        return (
          <Fragment key={kind}>
            {i > 0 && <span aria-hidden> · </span>}
            {isExhausted(usage, kind) ? (
              <span className="text-red-600">{t(`quota.${kind}Exhausted`, { time })}</span>
            ) : (
              <span>{t(`quota.${kind}`, { count: limit - used, limit })}</span>
            )}
          </Fragment>
        );
      })}
    </p>
  );
};

export default AIQuota;
