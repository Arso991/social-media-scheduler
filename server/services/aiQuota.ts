import { Types } from "mongoose";
import { AIUsage } from "../models/AIUsage.js";

// Free AI quotas are per API key, so shared by every user: without a daily
// limit per user, one busy account could use them up for everyone.
export type QuotaKind = "text" | "image";

const DEFAULT_LIMITS: Record<QuotaKind, number> = { text: 20, image: 5 };
const ENV_NAMES: Record<QuotaKind, string> = {
  text: "AI_TEXT_DAILY_LIMIT",
  image: "AI_IMAGE_DAILY_LIMIT",
};

export const dailyLimit = (kind: QuotaKind, env = process.env): number => {
  const value = Number(env[ENV_NAMES[kind]]);
  return env[ENV_NAMES[kind]]?.trim() && Number.isInteger(value) && value >= 0
    ? value
    : DEFAULT_LIMITS[kind];
};

// The day the counters belong to: they all start again at midnight UTC.
export const usageDay = (now = new Date()) => now.toISOString().slice(0, 10);
export const nextReset = (now = new Date()) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));

export class QuotaExceededError extends Error {
  constructor(kind: QuotaKind, limit: number) {
    super(
      kind === "text"
        ? `Vous avez utilisé vos ${limit} rédactions IA d'aujourd'hui. Vous pourrez en refaire demain.`
        : `Vous avez créé vos ${limit} images IA d'aujourd'hui. Choisissez une photo libre, ou revenez demain.`,
    );
    this.name = "QuotaExceededError";
  }
}

type UserId = Types.ObjectId | string;

// Count one request, or throw QuotaExceededError if the limit is reached.
// Atomic: the filter only matches below the limit, and when it does not
// match, the upsert collides with the existing document on the unique index.
export const reserve = async (user: UserId, kind: QuotaKind, now = new Date()) => {
  const limit = dailyLimit(kind);
  if (limit === 0) throw new QuotaExceededError(kind, limit);
  await AIUsage.init();
  try {
    await AIUsage.findOneAndUpdate(
      { user, day: usageDay(now), [kind]: { $lt: limit } },
      { $inc: { [kind]: 1 } },
      { upsert: true },
    );
  } catch (error: any) {
    if (error?.code === 11000) throw new QuotaExceededError(kind, limit);
    throw error;
  }
};

// Give a request back when the AI did not deliver.
export const release = async (user: UserId, kind: QuotaKind, now = new Date()) => {
  await AIUsage.updateOne(
    { user, day: usageDay(now), [kind]: { $gt: 0 } },
    { $inc: { [kind]: -1 } },
  );
};

// Run an AI request under the user's quota: counted only if it succeeds.
export const withQuota = async <T>(user: UserId, kind: QuotaKind, run: () => Promise<T>) => {
  const now = new Date();
  await reserve(user, kind, now);
  try {
    return await run();
  } catch (error) {
    await release(user, kind, now).catch(() => {});
    throw error;
  }
};

export const getUsage = async (user: UserId, now = new Date()) => {
  const usage = await AIUsage.findOne({ user, day: usageDay(now) }).lean();
  return {
    resetsAt: nextReset(now).toISOString(),
    text: { used: usage?.text ?? 0, limit: dailyLimit("text") },
    image: { used: usage?.image ?? 0, limit: dailyLimit("image") },
  };
};
