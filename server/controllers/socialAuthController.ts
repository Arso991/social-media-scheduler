import { Request, Response } from "express";
import zernio from "../config/zernio.js";
import { User } from "../models/User.js";
import { Account } from "../models/Account.js";
import {
  exchangeLinkedInCode,
  getLinkedInAuthUrl,
  getLinkedInProfile,
  isLinkedInConfigured,
  verifyLinkedInState,
} from "../services/providers/linkedin.js";
import { encryptToken } from "../utils/tokenCrypto.js";
import { getFacebookAuthUrl, isFacebookConfigured } from "../services/providers/facebook.js";
import { getInstagramAuthUrl, isInstagramConfigured } from "../services/providers/instagram.js";
import { clientOrigin } from "../config/env.js";

// Each user gets their own Zernio profile so they only see their own accounts.
const getOrCreateZernioProfile = async (user: any): Promise<string> => {
  try {
    if (user.zernioProfileId) {
      // Older versions gave every user the same profile: only its first
      // holder keeps it, the others get a fresh one below.
      const firstHolder = await User.findOne({
        zernioProfileId: user.zernioProfileId,
      })
        .sort({ createdAt: 1 })
        .select("_id");
      if (firstHolder?._id.equals(user._id)) {
        return user.zernioProfileId;
      }
    }

    const createResult = await zernio.profiles.createProfile({
      body: { name: `${user.name || user.email}'s workspace` } as any,
    });
    const created = (createResult.data as any)?.profile || createResult.data;

    const pid = created?._id || created?.id;

    if (!pid) {
      throw new Error("Failed to create Zernio Profile - no ID returned");
    }

    await User.findByIdAndUpdate(user._id, { zernioProfileId: pid });
    return pid;
  } catch (error: any) {
    console.error("getOrCreateZernioProfile Error :", error?.message || error);
    throw error;
  }
};

//Generate OAuth authorization URL
// GET /api/auth/:platform
export const generateAuthUrl = async (
  req: Request & { user?: any },
  res: Response,
): Promise<void> => {
  try {
    const { platform } = req.params;

    // LinkedIn personal profiles connect directly when the app is configured.
    if (platform === "linkedin" && isLinkedInConfigured()) {
      res.json({ url: getLinkedInAuthUrl(String(req.user._id), clientOrigin(req.headers.origin)) });
      return;
    }

    // Facebook Pages too, once the Meta app is configured
    if (platform === "facebook" && isFacebookConfigured()) {
      res.json({ url: getFacebookAuthUrl(String(req.user._id), clientOrigin(req.headers.origin)) });
      return;
    }

    // And Instagram professional accounts, with their own login
    if (platform === "instagram" && isInstagramConfigured()) {
      res.json({ url: getInstagramAuthUrl(String(req.user._id), clientOrigin(req.headers.origin)) });
      return;
    }

    const profileId = await getOrCreateZernioProfile(req.user);

    const redirectUrl = `${clientOrigin(req.headers.origin)}/accounts`;

    const result = await zernio.connect.getConnectUrl({
      path: { platform: platform as any },
      query: {
        profileId,
        redirectUrl: redirectUrl,
      },
    });

    const data = result.data as any;
    console.log("getConnectUrl response:", JSON.stringify(data, null, 2));

    const authUrl = data.authUrl;

    if (!authUrl) {
      throw new Error(
        `Zernio returned no authUrl. Full response: ${JSON.stringify(data)}`,
      );
    }

    res.json({ url: authUrl });
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};

// Sync connected accounts from zernio in MongoDB
// /api/auth/sync
export const syncAccount = async (
  req: Request & { user?: any },
  res: Response,
): Promise<void> => {
  try {
    const profileId = await getOrCreateZernioProfile(req.user);
    const result = await zernio.accounts.listAccounts({
      query: { profileId } as any,
    });

    const data = result.data as any;
    const zernioAccounts: any[] =
      data?.accounts || (Array.isArray(data) ? data : []);
    const supportedPlatforms = ["twitter", "linkedin", "facebook", "instagram"];
    const syncedAccounts = [];

    for (const zAccount of zernioAccounts) {
      const zid = zAccount._id || zAccount.id;
      if (!zid) {
        console.warn("Skipping account with no ID:", zAccount);
        continue;
      }

      const rawPlatform = (
        zAccount.platform ||
        zAccount.type ||
        ""
      ).toLowerCase();

      const normalizedPlatform = supportedPlatforms.find((p) =>
        rawPlatform.includes(p),
      );
      if (!normalizedPlatform) {
        console.log(`Skipping unsupported platform: "${rawPlatform}"`);
        continue;
      }

      const account = await Account.findOneAndUpdate(
        { zernioAccountId: zid },
        {
          user: req.user._id,
          platform: normalizedPlatform,
          handle:
            zAccount.username || zAccount.name || zAccount.handle || "Unknown",
          status: "connected",
          avatarUrl:
            zAccount.avatarUrl ||
            zAccount.picture ||
            zAccount.profile_image_url,
        },
        { upsert: true, returnDocument: "after" },
      );

      syncedAccounts.push(account);
    }

    res.json(syncedAccounts);
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};

// LinkedIn sends the browser back here after the member allows (or refuses)
// access. Public route: the user is identified by the signed state.
// GET /api/oauth/linkedin/callback
export const linkedinCallback = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const { code, state, error, error_description } = req.query as Record<
    string,
    string | undefined
  >;

  let target: { uid: string; origin: string };
  try {
    target = verifyLinkedInState(state || "");
  } catch {
    res.status(400).send("Lien de connexion LinkedIn invalide ou expiré. Recommencez depuis l'application.");
    return;
  }

  const back = (params: Record<string, string>) =>
    res.redirect(`${target.origin}/accounts?${new URLSearchParams(params)}`);

  if (error || !code) {
    back({ error: error_description || error || "Connexion LinkedIn annulée" });
    return;
  }

  try {
    const { accessToken, expiresAt } = await exchangeLinkedInCode(code);
    const profile = await getLinkedInProfile(accessToken);

    await Account.findOneAndUpdate(
      {
        user: target.uid,
        platform: "linkedin",
        provider: "direct",
        providerAccountId: profile.id,
      },
      {
        handle: profile.name,
        avatarUrl: profile.picture,
        accessToken: encryptToken(accessToken),
        tokenExpiresAt: expiresAt,
        status: "connected",
      },
      { upsert: true },
    );

    back({ connected: "linkedin", username: profile.name, sync: "false" });
  } catch (err: any) {
    console.error(
      "LinkedIn callback error:",
      err?.response?.data || err?.message,
    );
    back({ error: "La connexion à LinkedIn a échoué, réessayez" });
  }
};
