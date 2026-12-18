import type { PostMetrics, StatsNetwork, StatsPost } from "../types/types";
import { PLATFORMS } from "../assets/assets";
import { addDays, startOfDay } from "./calendar";

// A network's name as shown everywhere in the interface
export const networkName = (id: string) => PLATFORMS.find((p) => p.id === id)?.name ?? id;

export const STATS_NETWORKS: StatsNetwork[] = ["facebook", "instagram"];

// Categorical slots 1 and 2 of the validated chart palette (dataviz):
// blue for Facebook, orange for Instagram. Orange is below 3:1 on white,
// hence the legend, the tooltip and the table that always come with it.
export const SERIES_COLORS: Record<StatsNetwork, string> = { facebook: "#257de0", instagram: "#f47230" };

export type Totals = {
  views: number;
  reactions: number;
  comments: number;
  shares: number;
  saves: number;
  engagement: number;
};

const n = (value: number | null | undefined) => value ?? 0;

// What people did with a post: reactions, comments, shares and saves
export const engagement = (m: PostMetrics | null) =>
  m ? n(m.reactions) + n(m.comments) + n(m.shares) + n(m.saves) : 0;

const emptyTotals = (): Totals => ({ views: 0, reactions: 0, comments: 0, shares: 0, saves: 0, engagement: 0 });

const add = (totals: Totals, m: PostMetrics | null) => {
  if (!m) return;
  totals.views += n(m.views);
  totals.reactions += n(m.reactions);
  totals.comments += n(m.comments);
  totals.shares += n(m.shares);
  totals.saves += n(m.saves);
  totals.engagement += engagement(m);
};

type Figure = keyof PostMetrics;
const FIGURES: Figure[] = ["views", "reactions", "comments", "shares", "saves"];
const noneKnown = () => Object.fromEntries(FIGURES.map((f) => [f, false])) as Record<Figure, boolean>;

// Totals of the period, overall and per network. `known` tells which figures
// at least one post has, so an unknown one shows "—", not a made-up zero.
export const summarize = (posts: StatsPost[]) => {
  const totals = emptyTotals();
  const byNetwork = { facebook: emptyTotals(), instagram: emptyTotals() };
  const known = { total: noneKnown(), facebook: noneKnown(), instagram: noneKnown() };
  for (const post of posts) {
    for (const { platform, metrics } of post.networks) {
      add(totals, metrics);
      if (byNetwork[platform]) add(byNetwork[platform], metrics);
      for (const figure of FIGURES) {
        if (metrics?.[figure] != null) {
          known.total[figure] = true;
          if (known[platform]) known[platform][figure] = true;
        }
      }
    }
  }
  return { totals, byNetwork, known, hasViews: known.total.views };
};

// A post's figures over all its networks; views stay null when none is known
export const postScore = (post: StatsPost) => {
  let views: number | null = null;
  let total = 0;
  for (const { metrics } of post.networks) {
    total += engagement(metrics);
    if (metrics?.views != null) views = (views ?? 0) + metrics.views;
  }
  return { engagement: total, views };
};

// Best first: engagement, then views, then the most recent
// The best posts of the period: a post nobody reacted to or saw is left out
export const topPosts = (posts: StatsPost[], count = 5) =>
  posts
    .filter((post) => {
      const score = postScore(post);
      return score.engagement > 0 || n(score.views) > 0;
    })
    .sort((a, b) => {
      const sa = postScore(a);
      const sb = postScore(b);
      return (
        sb.engagement - sa.engagement ||
        n(sb.views) - n(sa.views) ||
        new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
      );
    })
    .slice(0, count);

// The posts from local midnight `days - 1` days ago, the period the chart
// shows (the server counts in 24-hour steps, a little further back)
export const inPeriod = (posts: StatsPost[], days: 30 | 90, now = new Date()) => {
  const from = addDays(startOfDay(now), -(days - 1)).getTime();
  return posts.filter((post) => new Date(post.publishedAt).getTime() >= from);
};

// The AI composer, prefilled with an idea and possibly a tone
export const composerLink = ({ idea, tone }: { idea: string; tone?: string }) => {
  const params = new URLSearchParams({ idea });
  if (tone) params.set("tone", tone);
  return `/ai-composer?${params}`;
};

// The first `length` characters of a text, without cutting an emoji in half
export const clip = (text: string, length: number) => Array.from(text).slice(0, length).join("");

export type Bucket = {
  start: Date;
  facebook: { engagement: number; views: number };
  instagram: { engagement: number; views: number };
};

const monday = (date: Date) => addDays(startOfDay(date), -((date.getDay() + 6) % 7));

// The chart's periods in local time: each of the last 30 days, or each week
// (from Monday) over the last 90 days. A post counts in its own period.
export const buckets = (posts: StatsPost[], days: 30 | 90, now = new Date()): Bucket[] => {
  const today = startOfDay(now);
  const starts: Date[] = [];
  if (days === 30) {
    for (let i = 29; i >= 0; i--) starts.push(addDays(today, -i));
  } else {
    for (let week = monday(addDays(today, -89)); week <= today; week = addDays(week, 7)) starts.push(week);
  }
  const data: Bucket[] = starts.map((start) => ({
    start,
    facebook: { engagement: 0, views: 0 },
    instagram: { engagement: 0, views: 0 },
  }));
  for (const post of posts) {
    const day = startOfDay(new Date(post.publishedAt));
    const key = days === 30 ? day : monday(day);
    const bucket = data.find((b) => b.start.getTime() === key.getTime());
    if (!bucket) continue;
    for (const { platform, metrics } of post.networks) {
      if (!bucket[platform]) continue;
      bucket[platform].engagement += engagement(metrics);
      bucket[platform].views += n(metrics?.views);
    }
  }
  return data;
};
