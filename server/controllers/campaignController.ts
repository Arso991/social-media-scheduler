import { Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import { Campaign } from "../models/Campaign.js";
import { Post } from "../models/Post.js";
import { AIUnavailableError, planCampaign } from "../services/ai/campaignPlanner.js";
import { cleanTone } from "../services/ai/textModel.js";
import { QuotaExceededError, withQuota } from "../services/aiQuota.js";

type AuthRequest = Request & { user?: any };

const PLATFORMS = ["twitter", "linkedin", "facebook", "instagram"];
export const MAX_CAMPAIGN_POSTS = 30;
const WEEK = 7 * 86_400_000;

const notFound = (res: Response) => res.status(404).json({ message: "Campagne introuvable" });

const findOwn = (req: AuthRequest) =>
  isValidObjectId(req.params.id)
    ? Campaign.findOne({ _id: String(req.params.id), user: req.user._id })
    : null;

// Create a campaign: the AI writes one draft post per slot.
// POST /api/campaigns  { topic, tone?, platforms[], slots[] (ISO dates, chosen by the browser in local time) }
export const createCampaign = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { topic, tone, platforms, slots } = req.body ?? {};
    const cleanTopic = typeof topic === "string" ? topic.trim() : "";
    if (!cleanTopic || cleanTopic.length > 1000) {
      res.status(400).json({ message: "Décrivez le thème de la campagne (1 000 caractères au plus)" });
      return;
    }
    if (
      !Array.isArray(platforms) ||
      platforms.length === 0 ||
      !platforms.every((p) => PLATFORMS.includes(p))
    ) {
      res.status(400).json({ message: "Choisissez au moins un réseau" });
      return;
    }
    // A slot is one date for every network, or one date per network
    // ({ linkedin: ISO, facebook: ISO }): all slots of the same kind
    const list: unknown[] = Array.isArray(slots) ? slots : [];
    if (list.length === 0 || list.length > MAX_CAMPAIGN_POSTS) {
      res.status(400).json({ message: `Une campagne compte de 1 à ${MAX_CAMPAIGN_POSTS} posts` });
      return;
    }
    const perNetwork = list.every((s) => s !== null && typeof s === "object" && !Array.isArray(s));
    if (!perNetwork && !list.every((s) => typeof s === "string")) {
      res.status(400).json({ message: "Créneaux invalides" });
      return;
    }
    const wanted = [...platforms].sort().join();
    if (perNetwork && list.some((s) => Object.keys(s as object).sort().join() !== wanted)) {
      res.status(400).json({ message: "Indiquez une heure pour chacun des réseaux de la campagne" });
      return;
    }
    const slotDates: Date[][] = list.map((s) =>
      perNetwork
        ? (platforms as string[]).map((p) => new Date(String((s as Record<string, unknown>)[p])))
        : [new Date(s as string)],
    );
    if (slotDates.flat().some((d) => isNaN(d.getTime()) || d.getTime() <= Date.now())) {
      res.status(400).json({ message: "Toutes les dates de la campagne doivent être à venir" });
      return;
    }
    // In order of each slot's first date; the plan follows that order
    const earliest = (dates: Date[]) => Math.min(...dates.map((d) => d.getTime()));
    const ordered = slotDates.map((dates, i) => ({ dates, i })).sort((a, b) => earliest(a.dates) - earliest(b.dates));
    const startDate = new Date(earliest(ordered[0].dates));
    const endDate = new Date(Math.max(...slotDates.flat().map((d) => d.getTime())));
    const weeks = Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime() + 1) / WEEK));

    // One AI request for the whole plan, so it counts as one
    const plan = await withQuota(req.user._id, "text", () =>
      planCampaign({
        topic: cleanTopic,
        tone,
        platforms,
        count: ordered.length,
        weeks,
        business: req.user.business,
      }),
    );

    const campaign = await Campaign.create({
      user: req.user._id,
      title: plan.title,
      topic: cleanTopic,
      tone: cleanTone(tone),
      platforms,
      startDate,
      endDate,
    });
    const posts = await Post.insertMany(
      plan.posts.flatMap((p, n) => {
        const { dates } = ordered[n];
        const common = { user: req.user._id, content: p.content, status: "draft", campaign: campaign._id, campaignPhase: p.phase };
        return perNetwork
          ? (platforms as string[]).map((platform, k) => ({ ...common, platforms: [platform], scheduledFor: dates[k] }))
          : [{ ...common, platforms, scheduledFor: dates[0] }];
      }),
    );

    res.status(201).json({ campaign, posts });
  } catch (error: any) {
    if (error instanceof QuotaExceededError) {
      res.status(429).json({ message: error.message });
      return;
    }
    if (error instanceof AIUnavailableError) {
      res.status(503).json({ message: error.message });
      return;
    }
    res.status(500).json({ message: error?.message || "Server error" });
  }
};

// The user's campaigns, newest first, with how many posts are at each status
// GET /api/campaigns
export const getCampaigns = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const campaigns = await Campaign.find({ user: req.user._id }).sort({ createdAt: -1 }).lean();
    const counts = await Post.aggregate([
      { $match: { user: req.user._id, campaign: { $in: campaigns.map((c) => c._id) } } },
      { $group: { _id: { campaign: "$campaign", status: "$status" }, n: { $sum: 1 } } },
    ]);
    const byCampaign = new Map<string, Record<string, number>>();
    for (const { _id, n } of counts) {
      const key = String(_id.campaign);
      byCampaign.set(key, { ...byCampaign.get(key), [_id.status]: n });
    }
    res.json(campaigns.map((c) => ({ ...c, counts: byCampaign.get(String(c._id)) ?? {} })));
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};

// GET /api/campaigns/:id
export const getCampaign = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const campaign = await findOwn(req);
    if (!campaign) return void notFound(res);
    const posts = await Post.find({ campaign: campaign._id, user: req.user._id }).sort({
      scheduledFor: 1,
    });
    res.json({ campaign, posts });
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};

// Validate: every draft still to come is scheduled for publication.
// POST /api/campaigns/:id/schedule
export const scheduleCampaign = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const campaign = await findOwn(req);
    if (!campaign) return void notFound(res);
    const now = new Date();
    const drafts = { campaign: campaign._id, user: req.user._id, status: "draft" as const };
    // Instagram publishes images only: those drafts wait for one
    const noImageForInstagram = {
      platforms: { $in: ["instagram" as const] },
      $or: [{ mediaUrl: { $exists: false } }, { mediaUrl: null }, { mediaUrl: "" }],
    };
    const { modifiedCount } = await Post.updateMany(
      { ...drafts, scheduledFor: { $gt: now }, $nor: [noImageForInstagram] },
      { $set: { status: "scheduled" } },
    );
    // Drafts whose date has passed stay drafts: the user picks a new date
    const skipped = await Post.countDocuments({ ...drafts, scheduledFor: { $lte: now } });
    const needImage = await Post.countDocuments({ ...drafts, scheduledFor: { $gt: now }, ...noImageForInstagram });
    res.json({ scheduled: modifiedCount, skipped, needImage });
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};

// Delete the campaign and its posts not yet published. Published posts stay
// in the history (and online), detached from the campaign.
// DELETE /api/campaigns/:id
export const deleteCampaign = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const campaign = await findOwn(req);
    if (!campaign) return void notFound(res);
    await Post.deleteMany({
      campaign: campaign._id,
      user: req.user._id,
      status: { $in: ["draft", "scheduled", "failed"] as ("draft" | "scheduled" | "failed")[] },
    });
    await Post.updateMany(
      { campaign: campaign._id, user: req.user._id },
      { $unset: { campaign: "", campaignPhase: "" } },
    );
    await campaign.deleteOne();
    res.status(204).end();
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};
