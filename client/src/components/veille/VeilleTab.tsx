import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ExternalLinkIcon, LightbulbIcon, Loader2Icon, PenLineIcon, RepeatIcon } from "lucide-react";
import api from "../../api/axios";
import { SEEN_KEY, useVeille } from "../../hooks/useVeille";
import type { StatsPost, Veille } from "../../types/types";
import { clip, composerLink, postScore, topPosts } from "../../utils/stats";
import ProgressBlock from "./ProgressBlock";

const card = "bg-white rounded-2xl border border-slate-200 p-5";
const sameButton =
  "shrink-0 inline-flex items-center gap-1.5 rounded-full border border-slate-200 hover:border-brand-300 hover:text-brand-700 text-slate-700 text-xs sm:text-sm px-3 py-2 transition-colors";

// The week's veille: progress, the sector, what works, and ideas to write
const VeilleTab = () => {
  const { t } = useTranslation();
  const { status, veille } = useVeille();
  const [posts, setPosts] = useState<StatsPost[] | null>(null);

  const loadPosts = useCallback(async () => {
    try {
      const { data } = await api.get("/api/stats", { params: { days: 90 } });
      setPosts(Array.isArray(data?.posts) ? data.posts : []);
    } catch {
      setPosts([]);
    }
  }, []);

  // The figures already known, then those older than 6 hours read again
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await loadPosts();
      try {
        const { data } = await api.post("/api/stats/refresh");
        if (!cancelled && data?.refreshed > 0) await loadPosts();
      } catch {
        // The figures shown are still valid
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadPosts]);

  // Shown: the dashboard no longer marks this veille as new
  useEffect(() => {
    if (veille) localStorage.setItem(SEEN_KEY, veille.week);
  }, [veille]);

  return (
    <div className="space-y-6">
      {status === "pending" && (
        <p role="status" className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2Icon className="size-4 animate-spin text-brand-600" aria-hidden="true" />
          {veille ? t("veille.refreshing") : t("veille.news.preparing")}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[260px_1fr] items-start">
        <ProgressBlock posts={posts} />
        <Sector status={status} veille={veille} />
      </div>

      {veille && <Impact veille={veille} posts={posts ?? []} />}
      {veille && <Ideas veille={veille} />}
      {veille && veille.sources.length > 0 && (
        <p className="text-xs text-slate-500">
          {t("veille.sources")}{" "}
          {veille.sources.map((source, i) => (
            <span key={source.url}>
              {i > 0 && ", "}
              <a href={source.url} target="_blank" rel="noopener noreferrer" className="hover:text-brand-700 underline-offset-2 hover:underline">
                {new URL(source.url).hostname.replace(/^www\./, "")}
              </a>
            </span>
          ))}
        </p>
      )}
    </div>
  );
};

const Sector = ({ status, veille }: { status: string; veille: Veille | null }) => {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="veille-sector" className={card}>
      <h3 id="veille-sector" className="text-slate-900 mb-2">
        {t("veille.sector.title")}
      </h3>
      {status === "noBusiness" ? (
        <p className="text-sm text-slate-600">
          {t("veille.news.noBusiness")}{" "}
          <Link to="/settings" className="text-brand-700 hover:underline">
            {t("veille.news.describe")}
          </Link>
        </p>
      ) : !veille ? (
        <p className="text-sm text-slate-600">{status === "pending" ? t("veille.news.preparing") : t("veille.news.later")}</p>
      ) : (
        <>
          <p className="text-sm text-slate-700 leading-relaxed">{veille.webMissing ? t("veille.sector.noNews") : veille.summary}</p>
          <ul className="mt-3 space-y-2">
            {veille.tips.map((tip) => (
              <li key={tip} className="flex gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-700">
                <LightbulbIcon className="size-4 shrink-0 mt-0.5 text-brand-600" aria-hidden="true" />
                {tip}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
};

const Impact = ({ veille, posts }: { veille: Veille; posts: StatsPost[] }) => {
  const { t } = useTranslation();
  const withStyle = (idea: string) => (veille.style ? `${idea} ${t("veille.stylePrompt", { style: veille.style })}` : idea);
  const own = topPosts(posts, 3);
  if (own.length === 0 && veille.webItems.length === 0) return null;
  const tag = "rounded-full bg-brand-50 text-brand-700 text-xs px-2 py-0.5";

  return (
    <section className={card}>
      <h3 id="veille-impact" className="text-slate-900 mb-1">
        {t("veille.impact.title")}
      </h3>
      <ul aria-labelledby="veille-impact" className="divide-y divide-slate-100">
        {own.map((post) => {
          const score = postScore(post);
          return (
            <li key={post._id} className="py-3 flex items-center gap-3">
              {post.mediaUrl && post.mediaType !== "video" && (
                <img src={post.mediaUrl} alt="" className="hidden sm:block size-12 rounded-lg object-cover shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm text-slate-700 line-clamp-2">{post.content}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span className={tag}>{t("veille.impact.yours")}</span>
                  <span className="tabular-nums">{t("stats.engagementCount", { count: score.engagement })}</span>
                  {score.views !== null && <span className="tabular-nums">{t("stats.viewsCount", { count: score.views })}</span>}
                </p>
              </div>
              <Link
                to={composerLink({ idea: withStyle(t("stats.redoPrompt", { text: clip(post.content, 300) })), tone: post.tone })}
                className={sameButton}
              >
                <RepeatIcon className="size-4" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">{t("veille.impact.same")}</span>
              </Link>
            </li>
          );
        })}
        {veille.webItems.map((item) => (
          <li key={item.url} className="py-3 flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-slate-700 hover:text-brand-700 inline-flex items-center gap-1"
              >
                {item.title}
                <ExternalLinkIcon className="size-3.5 shrink-0" aria-hidden="true" />
              </a>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span className={tag}>{t("veille.impact.web")}</span>
                <span>{item.source}</span>
                {item.why && <span className="text-slate-600">· {item.why}</span>}
              </p>
            </div>
            <Link
              to={composerLink({ idea: withStyle(t("veille.webPrompt", { title: item.title, why: item.why })) })}
              className={sameButton}
            >
              <RepeatIcon className="size-4" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">{t("veille.impact.same")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

const Ideas = ({ veille }: { veille: Veille }) => {
  const { t } = useTranslation();
  return (
    <section className={card}>
      <h3 id="veille-ideas" className="text-slate-900 mb-3">
        {t("veille.ideas.title")}
      </h3>
      <ul aria-labelledby="veille-ideas" className="grid gap-3 lg:grid-cols-3">
        {veille.ideas.map((idea, i) => (
          <li key={idea} className="flex">
            <Link
              to={composerLink({ idea })}
              className="group flex flex-1 flex-col gap-3 rounded-xl border border-slate-200 hover:border-brand-300 bg-slate-50/60 hover:bg-brand-50/40 p-4 transition-colors"
            >
              <span className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="shrink-0 size-6 rounded-full bg-brand-50 text-brand-700 text-xs flex items-center justify-center tabular-nums"
                >
                  {i + 1}
                </span>
                <span className="text-sm text-slate-700 leading-relaxed">{idea}</span>
              </span>
              <span className="mt-auto inline-flex items-center gap-1.5 self-end text-xs text-brand-700 group-hover:text-brand-800">
                <PenLineIcon className="size-3.5" aria-hidden="true" />
                {t("veille.ideas.write")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default VeilleTab;
