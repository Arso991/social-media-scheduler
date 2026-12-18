import { Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import { Account } from "../models/Account.js";
import { PendingFacebookPages } from "../models/PendingFacebookPages.js";
import {
  exchangeFacebookCode,
  grantedFacebookPermissions,
  listFacebookPages,
  verifyFacebookState,
} from "../services/providers/facebook.js";
import { encryptToken } from "../utils/tokenCrypto.js";

type Page = { id: string; name: string; picture?: string | null };

// One Page per user in the beta (one business each): connecting a Page
// replaces the one connected before. The token arrives already encrypted.
const connectPage = async (userId: string, page: Page, encryptedToken: string) => {
  await Account.deleteMany({
    user: userId,
    platform: "facebook",
    provider: "direct",
    providerAccountId: { $ne: page.id },
  });
  return Account.findOneAndUpdate(
    { user: userId, platform: "facebook", provider: "direct", providerAccountId: page.id },
    {
      handle: page.name,
      avatarUrl: page.picture ?? undefined,
      accessToken: encryptedToken,
      status: "connected",
    },
    { upsert: true, returnDocument: "after" },
  );
};

// Facebook sends the browser back here once the user allows (or refuses)
// access. Public route: the user is identified by the signed state.
// GET /api/oauth/facebook/callback
export const facebookCallback = async (req: Request, res: Response): Promise<void> => {
  const { code, state, error } = req.query as Record<string, string | undefined>;

  let target: { uid: string; origin: string };
  try {
    target = verifyFacebookState(state || "");
  } catch {
    res.status(400).send("Lien de connexion Facebook invalide ou expiré. Recommencez depuis l'application.");
    return;
  }

  const back = (params: Record<string, string>) =>
    res.redirect(`${target.origin}/accounts?${new URLSearchParams(params)}`);

  if (error || !code) {
    back({ error: "Connexion à Facebook annulée" });
    return;
  }

  try {
    const userToken = await exchangeFacebookCode(code);
    const pages = await listFacebookPages(userToken);

    if (pages.length === 0) {
      const granted = await grantedFacebookPermissions(userToken).catch(() => ["(illisible)"]);
      console.warn(`Facebook: no Page returned. Permissions granted: ${granted.join(", ") || "none"}`);
      back({
        error:
          "Aucune Page Facebook trouvée. Créez une Page, ou autorisez Calenpost à y accéder lors de la connexion",
      });
      return;
    }
    if (pages.length > 1) {
      const pending = await PendingFacebookPages.store(target.uid, pages);
      back({ facebookPages: pending._id.toString() });
      return;
    }

    const [page] = pages;
    await connectPage(target.uid, page, encryptToken(page.accessToken));
    back({ connected: "facebook", username: page.name, sync: "false" });
  } catch (err: any) {
    console.error("Facebook callback error:", err?.response?.data || err?.message);
    back({ error: "La connexion à Facebook a échoué, réessayez" });
  }
};

const findPending = (req: Request & { user?: any }) => {
  const id = String(req.params.pendingId);
  if (!isValidObjectId(id)) return null;
  return PendingFacebookPages.findOne({
    _id: id,
    user: req.user._id,
    expiresAt: { $gt: new Date() },
  });
};

const EXPIRED = "Ce choix de Page a expiré. Reconnectez Facebook.";

// The Pages to choose from, without their tokens
// GET /api/oauth/facebook/pages/:pendingId
export const listPendingPages = async (req: Request & { user?: any }, res: Response): Promise<void> => {
  try {
    const pending = await findPending(req);
    if (!pending) {
      res.status(404).json({ message: EXPIRED });
      return;
    }
    res.json(pending.pages.map(({ id, name, picture }) => ({ id, name, ...(picture && { picture }) })));
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};

// POST /api/oauth/facebook/pages/:pendingId  { pageId }
export const choosePage = async (req: Request & { user?: any }, res: Response): Promise<void> => {
  try {
    const pending = await findPending(req);
    const page = pending?.pages.find((p) => p.id === String(req.body?.pageId));
    if (!pending || !page) {
      res.status(404).json({ message: EXPIRED });
      return;
    }
    const account = await connectPage(String(req.user._id), page, page.accessToken);
    await pending.deleteOne();
    res.status(201).json(account);
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};
