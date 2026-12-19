import { Request, Response } from "express";
import { Post } from "../models/Post.js";
import { Generation } from "../models/Generation.js";
import { refreshStats, STATS_PLATFORMS } from "../services/stats/refreshStats.js";

const PERIODS = [30, 90];

// The published posts of the period with their figures on Facebook and Instagram
// GET /api/stats?days=30|90
export const getStats = async (req: Request & { user?: any }, res: Response): Promise<void> => {
  try {
    const days = req.query.days === undefined ? 30 : Number(req.query.days);
    if (!PERIODS.includes(days)) {
      res.status(400).json({ message: "Période invalide" });
      return;
    }
    const posts = await Post.find({
      user: req.user._id,
      status: "published",
      publishedAt: { $gte: new Date(Date.now() - days * 86_400_000) },
      "externalPosts.platform": { $in: STATS_PLATFORMS },
    })
      .sort({ publishedAt: -1 })
      .lean();

    // The tone of the generation a post was written from, to write another alike
    const generations = await Generation.find({ posts: { $in: posts.map((p) => p._id) } })
      .select("posts tone")
      .lean();
    const toneOf = new Map(generations.flatMap((g) => (g.posts ?? []).map((id) => [String(id), g.tone] as const)));

    res.json({
      days,
      posts: posts.map((post) => ({
        _id: post._id,
        content: post.content,
        mediaUrl: post.mediaUrl,
        mediaType: post.mediaType,
        publishedAt: post.publishedAt,
        tone: toneOf.get(String(post._id)),
        networks: post.externalPosts
          .filter((e) => (STATS_PLATFORMS as readonly string[]).includes(e.platform ?? ""))
          .map((e) => ({
            platform: e.platform,
            metrics: e.metrics
              ? {
                  views: e.metrics.views ?? null,
                  reactions: e.metrics.reactions ?? null,
                  comments: e.metrics.comments ?? null,
                  shares: e.metrics.shares ?? null,
                  saves: e.metrics.saves ?? null,
                }
              : null,
            metricsAt: e.metricsAt,
          })),
      })),
    });
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};

// Reads again the figures older than 6 hours
// POST /api/stats/refresh
export const refreshUserStats = async (req: Request & { user?: any }, res: Response): Promise<void> => {
  try {
    res.json({ refreshed: await refreshStats(String(req.user._id)) });
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};
