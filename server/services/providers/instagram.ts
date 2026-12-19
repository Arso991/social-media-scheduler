import axios from "axios";
import jwt from "jsonwebtoken";
import { decryptToken } from "../../utils/tokenCrypto.js";
import { ProviderAuthError } from "./errors.js";
import { textFor } from "../variants.js";
import { insightValue, insightsUnavailable, type PostMetrics } from "../stats/metrics.js";

// Direct Instagram integration through "Instagram API with Instagram Login":
// the user logs in with Instagram itself and allows three permissions; it
// works for professional accounts (Business or Creator), with no Facebook
// Page or business portfolio. Calenpost has a Meta app of its own for it
// (INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET). The token lasts 60 days and is
// renewed before it ends by services/instagramTokens.ts.

const apiVersion = () => process.env.INSTAGRAM_API_VERSION || "v26.0";
const graph = () => `https://graph.instagram.com/${apiVersion()}`;
const SCOPES = "instagram_business_basic,instagram_business_content_publish,instagram_business_manage_insights";

// Meta can hang: no call waits more than this (the scheduler must go on)
const TIMEOUT_MS = 15_000;
const call = (params: Record<string, unknown>) => ({ params, timeout: TIMEOUT_MS });

// Instagram prepares the image before it can be published
const POLL_ATTEMPTS = 5;
const POLL_MS = 3000;

export class InstagramAuthError extends ProviderAuthError {}

export const isInstagramConfigured = () =>
  Boolean(process.env.INSTAGRAM_APP_ID && process.env.INSTAGRAM_APP_SECRET && process.env.INSTAGRAM_REDIRECT_URI);

export const getInstagramAuthUrl = (userId: string, returnOrigin: string) => {
  const state = jwt.sign(
    { uid: userId, origin: returnOrigin, purpose: "instagram-connect" },
    process.env.JWT_SECRET!,
    { expiresIn: "10m" },
  );
  const params = new URLSearchParams({
    client_id: process.env.INSTAGRAM_APP_ID!,
    redirect_uri: process.env.INSTAGRAM_REDIRECT_URI!,
    response_type: "code",
    scope: SCOPES,
    state,
  });
  return `https://www.instagram.com/oauth/authorize?${params}`;
};

export const verifyInstagramState = (state: string) => {
  const payload = jwt.verify(state, process.env.JWT_SECRET!) as any;
  if (payload?.purpose !== "instagram-connect") {
    throw new Error("Invalid state");
  }
  return payload as { uid: string; origin: string };
};

// Instagram answers either with the object itself or inside a `data` list
const first = (data: any) => (Array.isArray(data?.data) ? data.data[0] : data) ?? {};

// A long-lived token lasts 60 days, when Instagram does not say
const SIXTY_DAYS_S = 60 * 86_400;
const expiry = (expiresIn: unknown) =>
  new Date(Date.now() + (Number(expiresIn) > 0 ? Number(expiresIn) : SIXTY_DAYS_S) * 1000);

// A refused token (code 190, or a 401) means the user must connect again
const authError = (err: any) => err?.response?.data?.error?.code === 190 || err?.response?.status === 401;

// The code is traded for a one-hour token, then for a 60-day one
export const exchangeInstagramCode = async (code: string) => {
  const { data: short } = await axios.post(
    "https://api.instagram.com/oauth/access_token",
    new URLSearchParams({
      client_id: process.env.INSTAGRAM_APP_ID!,
      client_secret: process.env.INSTAGRAM_APP_SECRET!,
      grant_type: "authorization_code",
      redirect_uri: process.env.INSTAGRAM_REDIRECT_URI!,
      // Instagram adds "#_" at the end of the code it sends back
      code: code.replace(/#_$/, ""),
    }),
    { timeout: TIMEOUT_MS },
  );
  const { data: answer } = await axios.get(
    "https://graph.instagram.com/access_token",
    call({
      grant_type: "ig_exchange_token",
      client_secret: process.env.INSTAGRAM_APP_SECRET!,
      access_token: first(short).access_token,
    }),
  );
  const data = first(answer);
  return { accessToken: data.access_token as string, expiresAt: expiry(data.expires_in) };
};

// A 60-day token gets 60 more days (it must be at least a day old)
export const refreshInstagramToken = async (accessToken: string) => {
  try {
    const { data: answer } = await axios.get(
      "https://graph.instagram.com/refresh_access_token",
      call({ grant_type: "ig_refresh_token", access_token: accessToken }),
    );
    const data = first(answer);
    return { accessToken: data.access_token as string, expiresAt: expiry(data.expires_in) };
  } catch (err: any) {
    if (authError(err)) throw new InstagramAuthError("Accès Instagram refusé, reconnectez le compte");
    throw err;
  }
};

// The professional account: `user_id` is the id used to publish
export const getInstagramProfile = async (accessToken: string) => {
  const { data: answer } = await axios.get(
    `${graph()}/me`,
    call({ fields: "user_id,username,profile_picture_url", access_token: accessToken }),
  );
  const data = first(answer);
  if (!data.user_id) throw new Error("Instagram account without user_id");
  return {
    id: String(data.user_id),
    username: data.username as string,
    picture: data.profile_picture_url as string | undefined,
  };
};

// Instagram takes JPEG only, between 4:5 and 1.91:1, at most 1440 px wide.
// Our images are on Cloudinary: ask it for a copy that fits, padded rather
// than cropped so nothing of the picture is lost.
export const instagramImageUrl = (url: string) =>
  url.replace(
    "/upload/",
    "/upload/" +
      "if_ar_lt_0.8/c_pad,ar_4:5,b_white/if_end/" +
      "if_ar_gt_1.91/c_pad,ar_1.91,b_white/if_end/" +
      "c_limit,w_1440/f_jpg,q_auto/",
  );

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Publishes the image with the text as caption; returns Instagram's media id.
export const publishToInstagram = async (
  account: any,
  post: any,
  { pollMs = POLL_MS }: { pollMs?: number } = {},
) => {
  if (post.mediaUrl && post.mediaType === "video") {
    throw new Error("Les vidéos ne sont pas encore prises en charge sur Instagram");
  }
  if (!post.mediaUrl) {
    throw new Error("Instagram exige une image : ajoutez-en une au post");
  }
  if (account.tokenExpiresAt && account.tokenExpiresAt <= new Date()) {
    throw new InstagramAuthError("Accès Instagram expiré, reconnectez le compte");
  }

  const accessToken = decryptToken(account.accessToken);
  const igId = account.providerAccountId;

  try {
    const { data: container } = await axios.post(`${graph()}/${igId}/media`, null, {
      params: { image_url: instagramImageUrl(post.mediaUrl), caption: textFor(post, "instagram"), access_token: accessToken },
      timeout: TIMEOUT_MS,
    });

    for (let attempt = 1; ; attempt++) {
      const { data } = await axios.get(`${graph()}/${container.id}`, {
        params: { fields: "status_code", access_token: accessToken },
        timeout: TIMEOUT_MS,
      });
      if (data.status_code === "FINISHED") break;
      if (data.status_code !== "IN_PROGRESS" || attempt >= POLL_ATTEMPTS) {
        throw new Error("Instagram n'a pas pu utiliser l'image de ce post");
      }
      await wait(pollMs);
    }

    const { data } = await axios.post(`${graph()}/${igId}/media_publish`, null, {
      params: { creation_id: container.id, access_token: accessToken },
      timeout: TIMEOUT_MS,
    });
    return data.id as string;
  } catch (err: any) {
    const graphError = err?.response?.data?.error;
    if (authError(err)) {
      throw new InstagramAuthError("Accès Instagram refusé, reconnectez le compte");
    }
    if (graphError?.message) {
      throw new Error(`Instagram : ${graphError.message}`);
    }
    throw err;
  }
};

// A published media's figures. Views, shares and saves need
// `instagram_business_manage_insights`: without it they stay null.
export const getInstagramMediaStats = async (account: any, mediaId: string): Promise<PostMetrics> => {
  const accessToken = decryptToken(account.accessToken);
  try {
    const { data } = await axios.get(`${graph()}/${mediaId}`, {
      params: { fields: "like_count,comments_count", access_token: accessToken },
      timeout: TIMEOUT_MS,
    });
    let insights: any = null;
    try {
      ({ data: insights } = await axios.get(`${graph()}/${mediaId}/insights`, {
        params: { metric: "views,shares,saved", access_token: accessToken },
        timeout: TIMEOUT_MS,
      }));
    } catch (err: any) {
      if (!insightsUnavailable(err)) throw err;
    }
    return {
      views: insightValue(insights, "views"),
      reactions: typeof data?.like_count === "number" ? data.like_count : null,
      comments: typeof data?.comments_count === "number" ? data.comments_count : null,
      shares: insightValue(insights, "shares"),
      saves: insightValue(insights, "saved"),
    };
  } catch (err: any) {
    if (authError(err)) {
      throw new InstagramAuthError("Accès Instagram refusé, reconnectez le compte");
    }
    throw err;
  }
};
