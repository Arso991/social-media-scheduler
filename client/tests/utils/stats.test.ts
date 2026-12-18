import { describe, expect, it } from "vitest";
import { buckets, clip, engagement, inPeriod, postScore, summarize, topPosts } from "../../src/utils/stats";
import type { PostMetrics, StatsPost } from "../../src/types/types";

const m = (over: Partial<PostMetrics> = {}): PostMetrics => ({
  views: null, reactions: 0, comments: 0, shares: 0, saves: null, ...over,
});
const post = (id: string, publishedAt: Date, networks: StatsPost["networks"]): StatsPost => ({
  _id: id, content: id, publishedAt: publishedAt.toISOString(), networks,
});
const NOW = new Date(2026, 11, 18, 10, 0); // vendredi 18 décembre 2026

describe("engagement", () => {
  it("adds reactions, comments, shares and saves, unknowns as zero", () => {
    expect(engagement(m({ reactions: 10, comments: 2, shares: 1, saves: 3 }))).toBe(16);
    expect(engagement(m({ reactions: null, shares: null }))).toBe(0);
    expect(engagement(null)).toBe(0);
  });
});

describe("summarize", () => {
  it("counts each network once and totals them", () => {
    const posts = [
      post("a", NOW, [
        { platform: "facebook", metrics: m({ reactions: 10, views: 100 }) },
        { platform: "instagram", metrics: m({ reactions: 5, saves: 2, views: 50 }) },
      ]),
    ];
    const { totals, byNetwork, hasViews } = summarize(posts);

    expect(byNetwork.facebook).toMatchObject({ reactions: 10, views: 100, engagement: 10 });
    expect(byNetwork.instagram).toMatchObject({ reactions: 5, saves: 2, engagement: 7 });
    expect(totals).toMatchObject({ reactions: 15, views: 150, engagement: 17 });
    expect(hasViews).toBe(true);
  });

  it("tells which figures are known on each network, so none is shown as a made-up zero", () => {
    const { known } = summarize([
      post("a", NOW, [
        { platform: "facebook", metrics: m({ shares: 2 }) },
        { platform: "instagram", metrics: m({ shares: null, saves: null }) },
      ]),
    ]);

    expect(known.facebook.shares).toBe(true);
    expect(known.instagram.shares).toBe(false);
    expect(known.total.shares).toBe(true);
    expect(known.total.views).toBe(false);
  });

  it("knows when no view is known yet", () => {
    expect(summarize([post("a", NOW, [{ platform: "facebook", metrics: m() }])]).hasViews).toBe(false);
  });
});

describe("postScore and topPosts", () => {
  it("ranks by engagement, then views, then the most recent", () => {
    const low = post("low", NOW, [{ platform: "facebook", metrics: m({ reactions: 1 }) }]);
    const high = post("high", NOW, [{ platform: "instagram", metrics: m({ reactions: 9 }) }]);
    const tieOld = post("tieOld", new Date(2026, 11, 1), [{ platform: "facebook", metrics: m({ reactions: 4 }) }]);
    const tieNew = post("tieNew", new Date(2026, 11, 10), [{ platform: "facebook", metrics: m({ reactions: 4 }) }]);
    const tieViews = post("tieViews", new Date(2026, 11, 2), [{ platform: "facebook", metrics: m({ reactions: 4, views: 10 }) }]);

    expect(postScore(tieViews)).toEqual({ engagement: 4, views: 10 });
    expect(postScore(low).views).toBeNull();
    expect(topPosts([low, tieOld, high, tieNew, tieViews], 4).map((p) => p._id)).toEqual(["high", "tieViews", "tieNew", "tieOld"]);
  });
});

describe("topPosts without results", () => {
  it("leaves out the posts nobody reacted to or saw", () => {
    const nothing = post("nothing", NOW, [{ platform: "facebook", metrics: m() }]);
    const seen = post("seen", NOW, [{ platform: "facebook", metrics: m({ views: 12 }) }]);

    expect(topPosts([nothing, seen]).map((p) => p._id)).toEqual(["seen"]);
  });
});

describe("inPeriod", () => {
  it("keeps the posts from local midnight 29 days ago, like the chart", () => {
    const first = post("first", new Date(2026, 10, 19, 0, 5), []);
    const before = post("before", new Date(2026, 10, 18, 23, 55), []);

    expect(inPeriod([first, before], 30, NOW).map((p) => p._id)).toEqual(["first"]);
    expect(inPeriod([first, before], 90, NOW)).toHaveLength(2);
  });
});

describe("clip", () => {
  it("never cuts an emoji in half", () => {
    const text = "a".repeat(299) + "🎉 fin";

    expect(clip(text, 300)).toBe("a".repeat(299) + "🎉");
  });
});

describe("buckets", () => {
  it("has one bucket per local day over 30 days, a late post counting on its own day", () => {
    const late = post("late", new Date(2026, 11, 17, 23, 30), [{ platform: "facebook", metrics: m({ reactions: 3, views: 20 }) }]);
    const data = buckets([late], 30, NOW);

    expect(data).toHaveLength(30);
    expect(data[29].start).toEqual(new Date(2026, 11, 18));
    const day17 = data.find((b) => b.start.getTime() === new Date(2026, 11, 17).getTime())!;
    expect(day17.facebook).toEqual({ engagement: 3, views: 20 });
    expect(day17.instagram).toEqual({ engagement: 0, views: 0 });
  });

  it("has weeks starting on Monday over 90 days", () => {
    const data = buckets([], 90, NOW);

    expect(data.length).toBeGreaterThanOrEqual(13);
    expect(data.every((b) => b.start.getDay() === 1)).toBe(true);
    expect(data.at(-1)!.start).toEqual(new Date(2026, 11, 14));
  });
});
