import { Account } from "../models/Account.js";
import { isInstagramConfigured } from "../services/providers/instagram.js";

// Instagram moved from Facebook Login for Business to Instagram Login: the
// old tokens never expired, the new ones always do. An Instagram account
// still connected without an expiry was connected the old way and must be
// connected again; without Instagram Login configured (Instagram through
// Zernio), it could never be used again and is removed. Runs at start-up,
// does nothing once they are all done.
export const disconnectLegacyInstagram = async (): Promise<number> => {
  const legacy = {
    platform: "instagram" as const,
    provider: "direct" as const,
    status: "connected" as const,
    tokenExpiresAt: { $exists: false },
  };
  if (!isInstagramConfigured()) return (await Account.deleteMany(legacy)).deletedCount;
  return (await Account.updateMany(legacy, { status: "disconnected" })).modifiedCount;
};
