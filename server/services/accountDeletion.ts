import { Types } from "mongoose";
import zernio from "../config/zernio.js";
import { cloudinary } from "../config/cloudinary.js";
import { User } from "../models/User.js";
import { Account } from "../models/Account.js";
import { Post } from "../models/Post.js";
import { Generation } from "../models/Generation.js";
import { ActivityLog } from "../models/ActivityLog.js";
import { Campaign } from "../models/Campaign.js";
import { AIUsage } from "../models/AIUsage.js";
import { Veille } from "../models/Veille.js";
import { PendingFacebookPages } from "../models/PendingFacebookPages.js";
import { assetFromUrl } from "../utils/cloudinaryAssets.js";

// Third-party clean-up is best effort: a provider being down must not keep
// someone from deleting their account. Failures are logged for a manual pass.
const attempt = async (what: string, action: () => Promise<unknown>) => {
  try {
    await action();
  } catch (error: any) {
    console.error(`Suppression de compte : échec (${what})`, error?.message || error);
  }
};

export const deleteUserAndData = async (userId: Types.ObjectId | string) => {
  const user = await User.findById(userId);
  if (!user) return;

  // 1. Networks connected through Zernio
  const zernioAccounts = await Account.find({
    user: user._id,
    zernioAccountId: { $exists: true, $ne: null },
  });
  for (const account of zernioAccounts) {
    await attempt(`compte Zernio ${account.zernioAccountId}`, () =>
      zernio.accounts.deleteAccount({ path: { accountId: account.zernioAccountId! } }),
    );
  }

  // 2. The Zernio profile, unless another user still uses it (shared profiles
  // from before one-profile-per-user).
  if (user.zernioProfileId) {
    const sharedWith = await User.exists({
      _id: { $ne: user._id },
      zernioProfileId: user.zernioProfileId,
    });
    if (!sharedWith) {
      await attempt(`profil Zernio ${user.zernioProfileId}`, () =>
        zernio.profiles.deleteProfile({ path: { profileId: user.zernioProfileId! } }),
      );
    }
  }

  // 3. Media we stored on Cloudinary for this user
  const [posts, generations] = await Promise.all([
    Post.find({ user: user._id }).select("mediaUrl"),
    Generation.find({ user: user._id }).select("mediaUrl mediaByPlatform"),
  ]);
  const urls = [
    ...posts.map((p) => p.mediaUrl),
    ...generations.flatMap((g) => [g.mediaUrl, ...(g.mediaByPlatform?.values() ?? [])]),
  ];
  const byType = new Map<string, Set<string>>();
  for (const url of urls) {
    const asset = assetFromUrl(url);
    if (!asset) continue;
    if (!byType.has(asset.resourceType)) byType.set(asset.resourceType, new Set());
    byType.get(asset.resourceType)!.add(asset.publicId);
  }
  for (const [resourceType, ids] of byType) {
    const all = [...ids];
    // The Admin API takes at most 100 public ids per call
    for (let i = 0; i < all.length; i += 100) {
      await attempt(`médias Cloudinary (${resourceType})`, () =>
        cloudinary.api.delete_resources(all.slice(i, i + 100), {
          resource_type: resourceType,
        }),
      );
    }
  }

  // 4. Our own data. Direct-network tokens go with the Account documents.
  await Promise.all([
    Account.deleteMany({ user: user._id }),
    Post.deleteMany({ user: user._id }),
    Generation.deleteMany({ user: user._id }),
    ActivityLog.deleteMany({ user: user._id }),
    Campaign.deleteMany({ user: user._id }),
    AIUsage.deleteMany({ user: user._id }),
    PendingFacebookPages.deleteMany({ user: user._id }),
    Veille.deleteMany({ user: user._id }),
  ]);
  await User.deleteOne({ _id: user._id });
};
