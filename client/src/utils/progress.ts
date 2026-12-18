import type { StatsPost } from "../types/types";
import { engagement } from "./stats";

const DAY = 86_400_000;
// A post's figures are nearly complete after 3 days
const SETTLE_DAYS = 3;
const PERIOD_DAYS = 28;
// Below this, a change in percent would mostly be chance
export const MIN_POSTS = 3;

// A post whose figures were read on Facebook or Instagram at least once.
// Others (LinkedIn, X, through Zernio, never read) have no figures: counting
// them as zero would make up a progress.
export const measured = (post: StatsPost) => post.networks.some((n) => n.metricsAt);

// Reactions, comments, shares and saves of a post on all its networks
export const postInteractions = (post: StatsPost) =>
  post.networks.filter((n) => n.metricsAt).reduce((sum, n) => sum + engagement(n.metrics), 0);

const exactAverage = (posts: StatsPost[]) =>
  posts.length ? posts.reduce((sum, p) => sum + postInteractions(p), 0) / posts.length : null;
const average = (posts: StatsPost[]) => {
  const value = exactAverage(posts);
  return value === null ? null : Math.round(value);
};

// The measured posts published in [from, to)
const between = (posts: StatsPost[], from: number, to: number) =>
  posts.filter((p) => {
    const at = new Date(p.publishedAt).getTime();
    return measured(p) && at >= from && at < to;
  });

export type Progress = {
  recent: number | null;
  previous: number | null;
  change: number | null;
  recentCount: number;
  previousCount: number;
};

// Interactions per post over the last 4 weeks (ending 3 days ago) against the
// 4 weeks before. No average under 3 posts, no change without both averages.
export const progress = (posts: StatsPost[], now = new Date()): Progress => {
  const end = now.getTime() - SETTLE_DAYS * DAY;
  const recentPosts = between(posts, end - PERIOD_DAYS * DAY, end);
  const previousPosts = between(posts, end - 2 * PERIOD_DAYS * DAY, end - PERIOD_DAYS * DAY);
  const recent = recentPosts.length >= MIN_POSTS ? exactAverage(recentPosts) : null;
  const previous = previousPosts.length >= MIN_POSTS ? exactAverage(previousPosts) : null;
  // From the exact averages: rounded first, 1.4 against 0.6 would show 0 %
  const change =
    recent !== null && previous !== null && previous > 0 ? Math.round(((recent - previous) / previous) * 100) : null;
  const round = (value: number | null) => (value === null ? null : Math.round(value));
  return {
    recent: round(recent),
    previous: round(previous),
    change,
    recentCount: recentPosts.length,
    previousCount: previousPosts.length,
  };
};

// Interactions per post for each of the last 12 weeks (7-day spans ending
// 3 days ago), oldest first; null for a week without a measured post.
export const weeklyAverages = (posts: StatsPost[], now = new Date()): (number | null)[] => {
  const end = now.getTime() - SETTLE_DAYS * DAY;
  return Array.from({ length: 12 }, (_, i) => {
    const to = end - (11 - i) * 7 * DAY;
    return average(between(posts, to - 7 * DAY, to));
  });
};
