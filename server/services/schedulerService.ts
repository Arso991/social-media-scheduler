import cron from "node-cron";
import { renewInstagramTokensDaily } from "./instagramTokens.js";
import { Post } from "../models/Post.js";
import { Account } from "../models/Account.js";
import { publishWithZernio } from "./providers/zernio.js";
import { publishToLinkedIn } from "./providers/linkedin.js";
import { publishToFacebook } from "./providers/facebook.js";
import { publishToInstagram } from "./providers/instagram.js";
import { ProviderAuthError } from "./providers/errors.js";
import { ActivityLog } from "../models/ActivityLog.js";

// A post stuck in "publishing" longer than this was interrupted (crash, restart).
const STALE_PUBLISHING_MS = 10 * 60 * 1000;

const failPost = async (post: any, reason: string) => {
  post.status = "failed";
  post.error = reason;
  await post.save();
  await ActivityLog.create({
    user: post.user,
    actionType: "POST_FAILED",
    description: reason,
    relatedPost: post._id,
  });
};

// Networks published through their own API; the others go through Zernio
const DIRECT_PUBLISHERS: Record<string, (account: any, post: any) => Promise<string>> = {
  linkedin: publishToLinkedIn,
  facebook: publishToFacebook,
  instagram: publishToInstagram,
};

const errorMessage = (err: any) =>
  err?.response?.data?.message || err?.message || "Erreur inconnue";

const publishPost = async (post: any) => {
  const accounts = await Account.find({
    user: post.user,
    platform: { $in: post.platforms },
    status: "connected",
    $or: [{ provider: "direct" }, { zernioAccountId: { $exists: true } }],
  } as any).select("+accessToken");

  if (accounts.length === 0) {
    await failPost(post, "Aucun compte connecté pour les plateformes choisies");
    return;
  }

  const direct = accounts.filter((a) => a.provider === "direct");
  // A network connected directly takes over from the same network on Zernio,
  // so the same profile or Page never gets the post twice.
  const directPlatforms = new Set(direct.map((a) => a.platform));
  const viaZernio = accounts.filter(
    (a) => a.provider !== "direct" && !directPlatforms.has(a.platform),
  );
  const succeeded: string[] = [];
  const failures: string[] = [];

  if (viaZernio.length > 0) {
    const label = viaZernio.map((a) => a.platform).join(", ");
    try {
      post.zernioPostId = await publishWithZernio(post, viaZernio);
      succeeded.push(label);
    } catch (err: any) {
      failures.push(`${label} : ${errorMessage(err)}`);
    }
  }

  for (const account of direct) {
    const label = `${account.platform} (${account.handle})`;
    try {
      const publish = DIRECT_PUBLISHERS[account.platform];
      if (!publish) {
        throw new Error("Publication directe non prise en charge pour ce réseau");
      }
      const postId = await publish(account, post);
      post.externalPosts.push({
        platform: account.platform,
        account: account._id,
        postId,
      });
      succeeded.push(label);
    } catch (err: any) {
      if (err instanceof ProviderAuthError) {
        account.status = "disconnected";
        await account.save();
      }
      failures.push(`${label} : ${errorMessage(err)}`);
    }
  }

  if (failures.length > 0) {
    console.error(`Failures for post ${post._id}:`, failures);
  }

  if (succeeded.length === 0) {
    await failPost(post, `Échec de la publication. ${failures.join(" ; ")}`);
    return;
  }

  post.status = "published";
  post.publishedAt = new Date();
  post.error =
    failures.length > 0 ? `Échec partiel. ${failures.join(" ; ")}` : undefined;
  await post.save();

  await ActivityLog.create({
    user: post.user,
    actionType: "POST_PUBLISHED",
    description: `Publié sur ${succeeded.join(", ")}`,
    relatedPost: post._id,
  });
  if (failures.length > 0) {
    await ActivityLog.create({
      user: post.user,
      actionType: "POST_FAILED",
      description: post.error,
      relatedPost: post._id,
    });
  }
};

let running = false;

// Publishes every post that is due. Safe to call often: each post is claimed
// atomically, so it is never published twice, even across server instances.
export const runScheduler = async () => {
  if (running) return { processed: 0, skipped: true };
  running = true;
  let processed = 0;

  try {
    const now = new Date();

    const stale = await Post.updateMany(
      {
        status: "publishing",
        publishingStartedAt: { $lte: new Date(now.getTime() - STALE_PUBLISHING_MS) },
      },
      { status: "failed", error: "Publication interrompue, vérifiez le réseau avant de reprogrammer" },
    );
    if (stale.modifiedCount > 0) {
      console.warn(`Marked ${stale.modifiedCount} interrupted post(s) as failed`);
    }

    while (true) {
      const post = await Post.findOneAndUpdate(
        { status: "scheduled", scheduledFor: { $lte: now } },
        { status: "publishing", publishingStartedAt: new Date() },
        { returnDocument: "after", sort: { scheduledFor: 1 } },
      );
      if (!post) break;

      processed++;
      await publishPost(post);
    }

    if (processed > 0) {
      console.log(`Processed ${processed} post(s) at ${now.toISOString()}`);
    }
  } catch (error) {
    console.error("Error in scheduler:", error);
  } finally {
    running = false;
  }

  // Instagram tokens last 60 days: renewed at most once a day, without
  // waiting for it, so a slow Meta never holds up publishing
  renewInstagramTokensDaily(new Date()).catch((error: any) =>
    console.error("Instagram token renewal error:", error?.message),
  );

  return { processed, skipped: false };
};

// SCHEDULER_MODE=external disables the in-process cron: an outside service
// (cron-job.org, GitHub Actions…) then calls POST /api/cron/publish instead.
// Needed on free hosts that put the server to sleep.
export const initScheduler = () => {
  if (process.env.SCHEDULER_MODE === "external") {
    console.log("Scheduler in external mode: waiting for /api/cron/publish");
    return;
  }

  cron.schedule("* * * * *", runScheduler);
  console.log("Scheduler service initialized");
};
