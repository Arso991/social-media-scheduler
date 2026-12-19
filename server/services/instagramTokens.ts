import { Account } from "../models/Account.js";
import { InstagramAuthError, refreshInstagramToken } from "./providers/instagram.js";
import { decryptToken, encryptToken } from "../utils/tokenCrypto.js";

// An Instagram token lasts 60 days: it is renewed when fewer than 10 are left
export const RENEW_BEFORE_MS = 10 * 86_400_000;
const DAY_MS = 86_400_000;

// Renews the connected Instagram tokens that end soon; returns how many were
// renewed. A token already over, or refused by Instagram, leaves its account
// disconnected (to connect again); a passing failure is tried next time.
// Each write only applies to the token that was read: a reconnection made
// meanwhile is never undone.
export const renewInstagramTokens = async (now = new Date()): Promise<number> => {
  const accounts = await Account.find({
    platform: "instagram",
    provider: "direct",
    status: "connected",
    tokenExpiresAt: { $lt: new Date(now.getTime() + RENEW_BEFORE_MS) },
  }).select("+accessToken");

  let renewed = 0;
  for (const account of accounts) {
    const same = { _id: account._id, status: "connected" as const, tokenExpiresAt: account.tokenExpiresAt! };
    if (account.tokenExpiresAt! <= now) {
      await Account.updateOne(same, { status: "disconnected" });
      continue;
    }
    try {
      const { accessToken, expiresAt } = await refreshInstagramToken(decryptToken(account.accessToken!));
      const { modifiedCount } = await Account.updateOne(same, {
        accessToken: encryptToken(accessToken),
        tokenExpiresAt: expiresAt,
      });
      renewed += modifiedCount;
    } catch (error: any) {
      if (error instanceof InstagramAuthError) {
        await Account.updateOne(same, { status: "disconnected" });
      } else {
        console.error("Instagram : renouvellement du jeton impossible", error?.response?.data?.error?.message || error?.message);
      }
    }
  }
  return renewed;
};

// Runs `task` at most once a period, never twice at the same time; only a
// pass that went through counts, so a failed one is tried again next call
export const onceADay = (task: (now: Date) => Promise<unknown>, periodMs = DAY_MS) => {
  let lastRun: number | null = null;
  let running = false;
  return async (now = new Date()) => {
    if (running || (lastRun !== null && now.getTime() - lastRun < periodMs)) return;
    running = true;
    try {
      await task(now);
      lastRun = now.getTime();
    } finally {
      running = false;
    }
  };
};

// Called by the scheduler every minute
export const renewInstagramTokensDaily = onceADay(async (now) => {
  const renewed = await renewInstagramTokens(now);
  if (renewed > 0) console.log(`Instagram : ${renewed} jeton(s) renouvelé(s)`);
});
