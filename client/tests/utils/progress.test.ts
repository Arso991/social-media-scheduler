import { describe, expect, it } from "vitest";
import { measured, postInteractions, progress, weeklyAverages } from "../../src/utils/progress";
import type { PostMetrics, StatsPost } from "../../src/types/types";

const NOW = new Date(2026, 11, 18, 10, 0);
const DAY = 86_400_000;
const m = (reactions: number, over: Partial<PostMetrics> = {}): PostMetrics => ({
  views: null, reactions, comments: 0, shares: 0, saves: null, ...over,
});
let id = 0;
const post = (daysAgo: number, reactions: number, read = true): StatsPost => ({
  _id: `p${++id}`,
  content: "x",
  publishedAt: new Date(NOW.getTime() - daysAgo * DAY).toISOString(),
  networks: [{ platform: "facebook", metrics: m(reactions), metricsAt: read ? NOW.toISOString() : undefined }],
});
const base = () => [post(5, 30), post(10, 20), post(20, 10), post(35, 10), post(40, 10), post(50, 10)];

describe("progress", () => {
  it("compares the last 4 weeks to the 4 before, per post", () => {
    expect(progress(base(), NOW)).toEqual({ recent: 20, previous: 10, change: 100, recentCount: 3, previousCount: 3 });
  });

  it("leaves out posts younger than 3 days, LinkedIn-only posts and posts never read", () => {
    const linkedinOnly: StatsPost = { ...post(6, 0), networks: [] };
    const posts = [...base(), post(1, 500), linkedinOnly, post(7, 900, false)];

    expect(progress(posts, NOW)).toEqual({ recent: 20, previous: 10, change: 100, recentCount: 3, previousCount: 3 });
    expect(measured(linkedinOnly)).toBe(false);
  });

  it("gives no change under 3 measured posts", () => {
    const result = progress([post(5, 30), post(10, 20), post(35, 10), post(40, 10), post(50, 10)], NOW);

    expect(result).toMatchObject({ recent: null, change: null, recentCount: 2, previous: 10 });
  });

  it("computes the change before rounding the averages", () => {
    const posts = [5, 6, 7, 8, 9].map((d, i) => post(d, [1, 1, 2, 1, 2][i]));
    posts.push(...[35, 36, 37, 38, 39].map((d, i) => post(d, [1, 0, 1, 0, 1][i])));

    expect(progress(posts, NOW)).toMatchObject({ recent: 1, previous: 1, change: 133 });
  });

  it("counts unknown figures as zero within a measured post", () => {
    const p = post(5, 0);
    p.networks = [
      { platform: "facebook", metrics: m(4, { comments: null, shares: 2 }), metricsAt: NOW.toISOString() },
      { platform: "instagram", metrics: m(6, { saves: 3 }), metricsAt: NOW.toISOString() },
    ];

    expect(postInteractions(p)).toBe(15);
  });
});

describe("weeklyAverages", () => {
  it("draws 12 weeks with gaps for weeks without posts", () => {
    const weeks = weeklyAverages([post(4, 10), post(5, 30), post(20, 8)], NOW);

    expect(weeks).toHaveLength(12);
    expect(weeks[11]).toBe(20); // 3 to 10 days ago
    expect(weeks[10]).toBeNull(); // 10 to 17 days ago
    expect(weeks[9]).toBe(8); // 17 to 24 days ago
  });
});
