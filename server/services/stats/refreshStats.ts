import { Account } from "../../models/Account.js";
import { Post } from "../../models/Post.js";
import { getFacebookPostStats } from "../providers/facebook.js";
import { getInstagramMediaStats } from "../providers/instagram.js";
import { ProviderAuthError } from "../providers/errors.js";
import type { PostMetrics } from "./metrics.js";

export const STATS_PLATFORMS = ["facebook", "instagram"] as const;
export const STATS_MAX_AGE_MS = 6 * 60 * 60_000;
export const STATS_WINDOW_DAYS = 90;
const MAX_READS = 40;
const PARALLEL = 5;

const FETCHERS: Record<string, (account: any, id: string) => Promise<PostMetrics>> = {
  facebook: getFacebookPostStats,
  instagram: getInstagramMediaStats,
};

// Access refused, or the post no longer exists on the network (Graph code 100)
const cannotBeRead = (error: any) =>
  error instanceof ProviderAuthError || error?.response?.data?.error?.code === 100;

// What Meta says when it refuses a read (its message and codes), which the
// HTTP status alone does not tell; never the request, which holds the token
const failureDetail = (error: any) => {
  const graph = error?.response?.data?.error;
  if (!graph) return error?.message;
  const codes = [graph.code != null && `code ${graph.code}`, graph.error_subcode != null && `sous-code ${graph.error_subcode}`]
    .filter(Boolean)
    .join(", ");
  return `${graph.message ?? error?.message}${codes ? ` (${codes})` : ""}`;
};

// Reads again the figures older than 6 hours of the posts published in the
// last 90 days, and returns how many were saved. A failure skips that one.
export const refreshStats = async (userId: string, now = new Date()): Promise<number> => {
  const stale = new Date(now.getTime() - STATS_MAX_AGE_MS);
  const posts = await Post.find({
    user: userId,
    status: "published",
    publishedAt: { $gte: new Date(now.getTime() - STATS_WINDOW_DAYS * 86_400_000) },
    externalPosts: {
      $elemMatch: {
        platform: { $in: STATS_PLATFORMS },
        $or: [{ metricsAt: { $exists: false } }, { metricsAt: { $lt: stale } }],
      },
    },
  })
    .sort({ publishedAt: -1 })
    .select("externalPosts")
    .lean();

  const candidates = posts.flatMap((post) =>
    post.externalPosts
      .filter(
        (e) =>
          (STATS_PLATFORMS as readonly string[]).includes(e.platform ?? "") &&
          e.postId &&
          (!e.metricsAt || e.metricsAt < stale),
      )
      .map((e) => ({ postId: post._id, entry: e })),
  );
  if (candidates.length === 0) return 0;

  const accounts = await Account.find({
    user: userId,
    provider: "direct",
    platform: { $in: STATS_PLATFORMS },
  }).select("+accessToken");
  // The entry's own account, or else the network's: a disconnected one
  // would only be refused
  const connected = accounts.filter((a) => a.status === "connected");
  const accountFor = (entry: any) =>
    connected.find((a) => entry.account && a._id.equals(entry.account)) ??
    connected.find((a) => a.platform === entry.platform);

  // Only the entries that have an account take one of the read places
  const reads = candidates
    .map((read) => ({ ...read, account: accountFor(read.entry) }))
    .filter((read) => read.account)
    .slice(0, MAX_READS);

  let saved = 0;
  for (let i = 0; i < reads.length; i += PARALLEL) {
    await Promise.all(
      reads.slice(i, i + PARALLEL).map(async ({ postId, entry, account }) => {
        // Claim the entry, so a refresh running at the same time skips it
        const claimed = await Post.updateOne(
          {
            _id: postId,
            externalPosts: {
              $elemMatch: { _id: entry._id, $or: [{ metricsAt: null }, { metricsAt: { $lt: stale } }] },
            },
          },
          { $set: { "externalPosts.$.metricsAt": now } },
        );
        if (claimed.modifiedCount === 0) return;
        const at = { _id: postId, "externalPosts._id": entry._id };
        try {
          const metrics = await FETCHERS[entry.platform!](account, entry.postId!);
          await Post.updateOne(at, { $set: { "externalPosts.$.metrics": metrics } });
          saved++;
        } catch (error: any) {
          console.error(`Statistiques ${entry.platform} : échec`, failureDetail(error));
          // A post that can't be read (access refused, post deleted) waits
          // 6 hours like the others; a passing failure is tried next time,
          // and the figures already saved stay.
          if (!cannotBeRead(error)) {
            await Post.updateOne(
              at,
              entry.metricsAt
                ? { $set: { "externalPosts.$.metricsAt": entry.metricsAt } }
                : { $unset: { "externalPosts.$.metricsAt": "" } },
            );
          }
        }
      }),
    );
  }
  return saved;
};
