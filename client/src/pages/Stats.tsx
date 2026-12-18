import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { BarChart3Icon, Loader2Icon, RefreshCwIcon, RepeatIcon } from "lucide-react";
import api from "../api/axios";
import { PLATFORMS } from "../assets/assets";
import { formatDateTime } from "../i18n/format";
import type { StatsNetwork, StatsPost } from "../types/types";
import { buckets, clip, networkName, inPeriod, postScore, SERIES_COLORS, STATS_NETWORKS, summarize, topPosts } from "../utils/stats";
import TrendChart from "../components/stats/TrendChart";

type Period = 30 | 90;
type Metric = "engagement" | "views";

const iconOf = (id: string) => PLATFORMS.find((p) => p.id === id)?.icon;
const format = (value: number, locale: string) => value.toLocaleString(locale);

const Stats = () => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const [days, setDays] = useState<Period>(30);
  const [posts, setPosts] = useState<StatsPost[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [updating, setUpdating] = useState(true);
  const [metric, setMetric] = useState<Metric>("engagement");
  const [sortBy, setSortBy] = useState<Metric>("engagement");
  const shownDays = useRef(days);

  const load = useCallback(async (period: Period) => {
    try {
      const { data } = await api.get("/api/stats", { params: { days: period } });
      if (shownDays.current !== period) return;
      setPosts(inPeriod(Array.isArray(data?.posts) ? data.posts : [], period));
      setFailed(false);
    } catch {
      if (shownDays.current === period) setFailed(true);
    }
  }, []);

  useEffect(() => {
    shownDays.current = days;
    (async () => {
      await load(days);
    })();
  }, [days, load]);

  // Once per visit, the figures older than 6 hours are read again. A failure
  // here leaves the figures already shown, still valid.
  useEffect(() => {
    let cancelled = false;
    api
      .post("/api/stats/refresh")
      .then(({ data }) => {
        if (!cancelled && data?.refreshed > 0) return load(shownDays.current);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setUpdating(false);
      });
    return () => {
      cancelled = true;
    };
  }, [load]);

  const retry = () => {
    setFailed(false);
    load(days);
  };

  const summary = summarize(posts ?? []);
  const best = topPosts(posts ?? []);
  const sortMetric: Metric = summary.hasViews ? sortBy : "engagement";
  const sorted = [...(posts ?? [])].sort((a, b) => {
    const sa = postScore(a);
    const sb = postScore(b);
    return sortMetric === "views" ? (sb.views ?? 0) - (sa.views ?? 0) : sb.engagement - sa.engagement;
  });
  const chartMetric: Metric = summary.hasViews ? metric : "engagement";

  const tiles = ["views", "reactions", "comments", "shares"] as const;
  const shown = (scope: "total" | StatsNetwork, key: (typeof tiles)[number]) =>
    summary.known[scope][key]
      ? format(scope === "total" ? summary.totals[key] : summary.byNetwork[scope][key], locale)
      : "—";

  const redoLink = (post: StatsPost) => {
    const params = new URLSearchParams({ idea: t("stats.redoPrompt", { text: clip(post.content, 300) }) });
    if (post.tone) params.set("tone", post.tone);
    return `/ai-composer?${params}`;
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl text-slate-900">{t("stats.title")}</h2>
          <p className="text-slate-500 text-sm mt-0.5 flex items-center gap-1.5">
            {updating ? (
              <>
                <RefreshCwIcon className="size-3.5 animate-spin" aria-hidden="true" />
                {t("stats.updating")}
              </>
            ) : (
              t("stats.intro")
            )}
          </p>
        </div>
        <div className="inline-flex rounded-full border border-slate-200 bg-white p-1" role="group" aria-label={t("stats.period")}>
          {([30, 90] as const).map((period) => (
            <button
              key={period}
              type="button"
              aria-pressed={days === period}
              onClick={() => setDays(period)}
              className="px-4 py-1.5 rounded-full text-sm text-slate-600 aria-pressed:bg-brand-600 aria-pressed:text-white transition-colors"
            >
              {t("stats.days", { count: period })}
            </button>
          ))}
        </div>
      </div>

      {failed && posts === null ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-16 px-6 text-center space-y-3">
          <p className="text-slate-600">{t("stats.loadError")}</p>
          <button
            type="button"
            onClick={retry}
            className="inline-flex rounded-full bg-brand-600 hover:bg-brand-700 text-white text-sm px-4 py-2.5 transition-colors"
          >
            {t("stats.retry")}
          </button>
        </div>
      ) : posts === null ? (
        <div role="status" className="py-20 flex justify-center text-slate-400">
          <Loader2Icon className="size-6 animate-spin" aria-hidden="true" />
          <span className="sr-only">{t("stats.loading")}</span>
        </div>
      ) : posts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-16 px-6 text-center space-y-3">
          <div className="size-12 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto text-slate-300">
            <BarChart3Icon className="size-6" />
          </div>
          <p className="text-slate-600">{t("stats.empty")}</p>
          <Link
            to="/ai-composer"
            className="inline-flex rounded-full bg-brand-600 hover:bg-brand-700 text-white text-sm px-4 py-2.5 transition-colors"
          >
            {t("stats.emptyAction")}
          </Link>
        </div>
      ) : (
        <>
          {/* Totals of the period */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
            {tiles.map((key) => (
              <div key={key} className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-5">
                <div className="text-2xl sm:text-3xl font-medium text-slate-900 tabular-nums">{shown("total", key)}</div>
                <p className="mt-1 text-xs sm:text-sm text-slate-500">{t(`stats.metrics.${key}`)}</p>
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                  {STATS_NETWORKS.map((n) => (
                    <span key={n} className="inline-flex items-center gap-1">
                      <span aria-hidden="true" className="size-2 rounded-sm" style={{ background: SERIES_COLORS[n] }} />
                      {networkName(n)}{" "}
                      <span className="tabular-nums text-slate-700">
                        {shown(n, key)}
                      </span>
                    </span>
                  ))}
                </p>
              </div>
            ))}
          </div>
          {!summary.hasViews && <p className="text-sm text-slate-500 -mt-4">{t("stats.viewsPending")}</p>}

          {/* Over time */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="text-slate-900">{t("stats.chart.heading")}</h3>
              <div className="inline-flex rounded-full bg-slate-100 p-1" role="group" aria-label={t("stats.chart.metric")}>
                {(["engagement", "views"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={chartMetric === m}
                    disabled={m === "views" && !summary.hasViews}
                    onClick={() => setMetric(m)}
                    className="px-3 py-1 rounded-full text-xs text-slate-600 aria-pressed:bg-white aria-pressed:text-slate-900 aria-pressed:shadow-sm disabled:opacity-40"
                  >
                    {t(`stats.metrics.${m}`)}
                  </button>
                ))}
              </div>
            </div>
            <TrendChart data={buckets(posts, days)} metric={chartMetric} period={days === 30 ? "day" : "week"} />
          </section>

          {/* What worked best, to do it again */}
          {best.length > 0 && (
          <section className="space-y-3">
            <h3 id="best-posts" className="text-slate-900">{t("stats.best")}</h3>
            <ol aria-labelledby="best-posts" className="grid gap-3">
              {best.map((post, index) => {
                const score = postScore(post);
                return (
                  <li key={post._id} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex gap-4">
                    <span aria-hidden="true" className="text-2xl font-medium tabular-nums text-slate-300 w-6 shrink-0">
                      {index + 1}
                    </span>
                    {post.mediaUrl && post.mediaType !== "video" && (
                      <img src={post.mediaUrl} alt="" className="hidden sm:block size-20 rounded-xl object-cover shrink-0" />
                    )}
                    <div className="min-w-0 flex-1 space-y-2">
                      <p className="text-sm text-slate-700 line-clamp-2">{post.content}</p>
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span>{formatDateTime(post.publishedAt)}</span>
                        {post.networks.map(({ platform }) => {
                          const Icon = iconOf(platform);
                          return Icon ? <Icon key={platform} className="size-3.5" aria-label={networkName(platform)} role="img" /> : null;
                        })}
                        <span className="tabular-nums text-slate-700">
                          {t("stats.engagementCount", { count: score.engagement })}
                        </span>
                        {score.views !== null && (
                          <span className="tabular-nums">{t("stats.viewsCount", { count: score.views })}</span>
                        )}
                      </p>
                    </div>
                    <Link
                      to={redoLink(post)}
                      className="self-center shrink-0 inline-flex items-center gap-1.5 rounded-full border border-slate-200 hover:border-brand-300 hover:text-brand-700 text-slate-700 text-xs sm:text-sm px-3 py-2 transition-colors"
                    >
                      <RepeatIcon className="size-4" aria-hidden="true" />
                      <span className="sr-only sm:not-sr-only">{t("stats.redo")}</span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
          )}

          {/* Every post of the period */}
          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-100">
              <h3 className="text-slate-900">{t("stats.all", { count: posts.length })}</h3>
              <div className="inline-flex rounded-full bg-slate-100 p-1" role="group" aria-label={t("stats.sortBy")}>
                {(["engagement", "views"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={sortMetric === m}
                    disabled={m === "views" && !summary.hasViews}
                    onClick={() => setSortBy(m)}
                    className="px-3 py-1 rounded-full text-xs text-slate-600 aria-pressed:bg-white aria-pressed:text-slate-900 aria-pressed:shadow-sm disabled:opacity-40"
                  >
                    {t(`stats.metrics.${m}`)}
                  </button>
                ))}
              </div>
            </div>
            <ul className="divide-y divide-slate-100">
              {sorted.map((post) => {
                const score = postScore(post);
                return (
                  <li key={post._id} className="px-5 sm:px-6 py-3.5 flex items-center gap-4 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="text-slate-700 truncate">{post.content}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{formatDateTime(post.publishedAt)}</p>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <p className="text-slate-900">{t("stats.engagementCount", { count: score.engagement })}</p>
                      <p className="text-xs text-slate-500">
                        {score.views !== null ? t("stats.viewsCount", { count: score.views }) : "—"}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <p className="text-xs text-slate-500">{t("stats.soon")}</p>
        </>
      )}
    </div>
  );
};

export default Stats;
