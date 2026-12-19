import { Request, Response } from "express";
import { Account } from "../models/Account.js";
import {
  exchangeInstagramCode,
  getInstagramProfile,
  verifyInstagramState,
} from "../services/providers/instagram.js";
import { encryptToken } from "../utils/tokenCrypto.js";

// Meta sends the browser back here once the user allows (or refuses)
// access. Public route: the user is identified by the signed state.
// GET /api/oauth/instagram/callback
export const instagramCallback = async (req: Request, res: Response): Promise<void> => {
  const { code, state, error } = req.query as Record<string, string | undefined>;

  let target: { uid: string; origin: string };
  try {
    target = verifyInstagramState(state || "");
  } catch {
    res.status(400).send("Lien de connexion Instagram invalide ou expiré. Recommencez depuis l'application.");
    return;
  }

  const back = (params: Record<string, string>) =>
    res.redirect(`${target.origin}/accounts?${new URLSearchParams(params)}`);

  if (error || !code) {
    back({ error: "Connexion à Instagram annulée" });
    return;
  }

  try {
    const { accessToken, expiresAt } = await exchangeInstagramCode(code);
    let profile;
    try {
      profile = await getInstagramProfile(accessToken);
    } catch (err: any) {
      console.error("Instagram profile error:", err?.response?.data?.error?.message || err?.message);
      // Instagram answering a refusal (4xx): Instagram Login only gives
      // access to professional accounts. Anything else is a passing failure.
      const status = err?.response?.status;
      if (!(status >= 400 && status < 500)) throw err;
      back({
        error:
          "Connexion refusée par Instagram. Seuls les comptes professionnels (Entreprise ou Créateur) peuvent être connectés",
      });
      return;
    }

    // One Instagram account per user in the beta (one business each)
    await Account.deleteMany({
      user: target.uid,
      platform: "instagram",
      provider: "direct",
      providerAccountId: { $ne: profile.id },
    });
    await Account.findOneAndUpdate(
      { user: target.uid, platform: "instagram", provider: "direct", providerAccountId: profile.id },
      {
        handle: profile.username,
        avatarUrl: profile.picture,
        accessToken: encryptToken(accessToken),
        status: "connected",
        // 60 days, renewed by services/instagramTokens.ts
        tokenExpiresAt: expiresAt,
      },
      { upsert: true },
    );

    back({ connected: "instagram", username: profile.username, sync: "false" });
  } catch (err: any) {
    console.error("Instagram callback error:", err?.response?.data?.error?.message || err?.message);
    back({ error: "La connexion à Instagram a échoué, réessayez" });
  }
};
