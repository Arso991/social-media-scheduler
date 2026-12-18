import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon } from "lucide-react";
import type { StatsPost } from "../../types/types";
import { measured, progress, weeklyAverages } from "../../utils/progress";

const W = 220;
const H = 56;

// The 12 weekly averages as a line, broken where a week had no post
const Sparkline = ({ values, label }: { values: (number | null)[]; label: string }) => {
  const known = values.filter((v): v is number => v !== null);
  if (known.length < 2) return null;
  const max = Math.max(...known, 1);
  const x = (i: number) => (i / (values.length - 1)) * W;
  const y = (v: number) => H - 4 - (v / max) * (H - 8);
  const runs: string[] = [];
  let run: string[] = [];
  values.forEach((v, i) => {
    if (v === null) {
      if (run.length) runs.push(run.join(" "));
      run = [];
    } else run.push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  });
  if (run.length) runs.push(run.join(" "));
  let lastIndex = values.length - 1;
  while (values[lastIndex] === null) lastIndex--;
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="mt-3 w-full h-14">
      {runs.map((points) =>
        points.includes(" ") ? (
          <polyline key={points} points={points} fill="none" className="stroke-brand-600" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        ) : null,
      )}
      <circle cx={x(lastIndex)} cy={y(values[lastIndex]!)} r={3.5} className="fill-brand-600" />
    </svg>
  );
};

// Interactions per post, the last 4 weeks against the 4 before, and the trend
const ProgressBlock = ({ posts }: { posts: StatsPost[] | null }) => {
  const { t, i18n } = useTranslation();
  const result = posts ? progress(posts) : null;
  const weeks = posts ? weeklyAverages(posts) : [];
  const format = (value: number) => value.toLocaleString(i18n.language);

  let body;
  if (!posts || !result) {
    body = <div className="h-24 rounded-xl bg-slate-50 animate-pulse" />;
  } else if (!posts.some(measured)) {
    body = (
      <div className="space-y-3 text-sm text-slate-600">
        <p>{t("veille.progress.noFigures")}</p>
        <Link to="/accounts" className="text-brand-700 hover:underline">
          {t("veille.progress.connect")}
        </Link>
      </div>
    );
  } else {
    const change = result.change;
    const Arrow = change === null || change === 0 ? MinusIcon : change > 0 ? ArrowUpRightIcon : ArrowDownRightIcon;
    const tone = change === null || change === 0 ? "text-slate-600" : change > 0 ? "text-emerald-700" : "text-amber-700";
    body = (
      <>
        <p className="text-xs text-slate-500">{t("veille.progress.perPost")}</p>
        {result.recent === null ? (
          <p className="mt-2 text-sm text-slate-600">{t("veille.progress.notEnough")}</p>
        ) : (
          <>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-3xl font-medium text-slate-900 tabular-nums">{format(result.recent)}</span>
              {change !== null && (
                <span className={`inline-flex items-center gap-0.5 text-sm ${tone}`}>
                  <Arrow className="size-4 self-center" aria-hidden="true" />
                  {t("veille.progress.change", { sign: change > 0 ? "+" : change < 0 ? "−" : "", value: Math.abs(change) })}
                </span>
              )}
            </div>
            {result.previous !== null && (
              <p className="text-xs text-slate-500">{t("veille.progress.previous", { value: format(result.previous) })}</p>
            )}
          </>
        )}
        <Sparkline values={weeks} label={t("veille.progress.trend")} />
      </>
    );
  }

  return (
    <section aria-labelledby="veille-progress" className="bg-white rounded-2xl border border-slate-200 p-5">
      <h3 id="veille-progress" className="text-slate-900 mb-2">
        {t("veille.progress.title")}
      </h3>
      {body}
    </section>
  );
};

export default ProgressBlock;
