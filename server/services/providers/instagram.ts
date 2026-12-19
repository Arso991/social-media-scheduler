import axios from "axios";
import jwt from "jsonwebtoken";
import { decryptToken } from "../../utils/tokenCrypto.js";
import { PROVIDER_TIMEOUT_MS, ProviderAuthError } from "./errors.js";
import { textFor } from "../variants.js";
import { insightValue, insightsUnavailable, type PostMetrics } from "../stats/metrics.js";

// Direct Instagram integration through "Instagram API with Unified Login",
// the only setup Meta offers new apps: the user logs in with Instagram or
// Facebook on Meta's dialog (Facebook Login for Business with a configuration)
// and shares a professional account (Business or Creator); no Page needed.
// The token is a business integration system user token, valid until the
// user removes the app (expiry chosen in the configuration: "never").
// Same Meta app as Facebook: FACEBOOK_APP_ID and FACEBOOK_APP_SECRET.

const apiVersion = () => process.env.INSTAGRAM_API_VERSION || "v26.0";
const graph = () => `https://graph.facebook.com/${apiVersion()}`;

// Instagram prepares the image before it can be published
const POLL_ATTEMPTS = 5;
const POLL_MS = 3000;

export class InstagramAuthError extends ProviderAuthError {}

export const isInstagramConfigured = () =>
  Boolean(
    process.env.FACEBOOK_APP_ID &&
      process.env.FACEBOOK_APP_SECRET &&
      process.env.INSTAGRAM_CONFIG_ID &&
      process.env.INSTAGRAM_REDIRECT_URI,
  );

export const getInstagramAuthUrl = (userId: string, returnOrigin: string) => {
  const state = jwt.sign(
    { uid: userId, origin: returnOrigin, purpose: "instagram-connect" },
    process.env.JWT_SECRET!,
    { expiresIn: "10m" },
  );
  const params = new URLSearchParams({
    client_id: process.env.FACEBOOK_APP_ID!,
    config_id: process.env.INSTAGRAM_CONFIG_ID!,
    redirect_uri: process.env.INSTAGRAM_REDIRECT_URI!,
    response_type: "code",
    // As in the login URL Meta's dashboard gives: makes Facebook Login for
    // Business honour response_type=code
    override_default_response_type: "true",
    // Offers both "log in with Instagram" and "with Facebook", even to
    // someone already logged in to Facebook
    prompt: "login",
    state,
  });
  return `https://www.facebook.com/${apiVersion()}/dialog/oauth?${params}`;
};

export const verifyInstagramState = (state: string) => {
  const payload = jwt.verify(state, process.env.JWT_SECRET!) as any;
  if (payload?.purpose !== "instagram-connect") {
    throw new Error("Invalid state");
  }
  return payload as { uid: string; origin: string };
};

export const exchangeInstagramCode = async (code: string) => {
  const { data } = await axios.get(`${graph()}/oauth/access_token`, {
    timeout: PROVIDER_TIMEOUT_MS,
    params: {
      client_id: process.env.FACEBOOK_APP_ID!,
      client_secret: process.env.FACEBOOK_APP_SECRET!,
      redirect_uri: process.env.INSTAGRAM_REDIRECT_URI!,
      code,
    },
  });
  return {
    accessToken: data.access_token as string,
    // Only if the configuration gives the token an expiry
    expiresAt: data.expires_in ? new Date(Date.now() + Number(data.expires_in) * 1000) : undefined,
  };
};

export class NoInstagramAccountError extends Error {}

// The professional account the user shared during login (the first one if
// they shared several: one Instagram account per user in the beta)
export const getInstagramProfile = async (accessToken: string) => {
  const { data } = await axios.get(`${graph()}/me/assigned_instagram_accounts`, {
    timeout: PROVIDER_TIMEOUT_MS,
    params: { fields: "id,username,profile_picture_url", access_token: accessToken },
  });
  const account = data.data?.[0];
  if (!account) {
    throw new NoInstagramAccountError("No Instagram account shared");
  }
  return {
    id: String(account.id),
    username: account.username as string,
    picture: account.profile_picture_url as string | undefined,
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
      timeout: PROVIDER_TIMEOUT_MS,
      params: { image_url: instagramImageUrl(post.mediaUrl), caption: textFor(post, "instagram"), access_token: accessToken },
    });

    for (let attempt = 1; ; attempt++) {
      const { data } = await axios.get(`${graph()}/${container.id}`, {
        timeout: PROVIDER_TIMEOUT_MS,
        params: { fields: "status_code", access_token: accessToken },
      });
      if (data.status_code === "FINISHED") break;
      if (data.status_code !== "IN_PROGRESS" || attempt >= POLL_ATTEMPTS) {
        throw new Error("Instagram n'a pas pu utiliser l'image de ce post");
      }
      await wait(pollMs);
    }

    const { data } = await axios.post(`${graph()}/${igId}/media_publish`, null, {
      timeout: PROVIDER_TIMEOUT_MS,
      params: { creation_id: container.id, access_token: accessToken },
    });
    return data.id as string;
  } catch (err: any) {
    const graphError = err?.response?.data?.error;
    if (graphError?.code === 190 || err?.response?.status === 401) {
      throw new InstagramAuthError("Accès Instagram refusé, reconnectez le compte");
    }
    if (graphError?.message) {
      throw new Error(`Instagram : ${graphError.message}`);
    }
    throw err;
  }
};

// A published media's figures. Views, shares and saves need
// `instagram_manage_insights`: without it they stay null.
export const getInstagramMediaStats = async (account: any, mediaId: string): Promise<PostMetrics> => {
  const accessToken = decryptToken(account.accessToken);
  try {
    const { data } = await axios.get(`${graph()}/${mediaId}`, {
      timeout: PROVIDER_TIMEOUT_MS,
      params: { fields: "like_count,comments_count", access_token: accessToken },
    });
    let insights: any = null;
    try {
      ({ data: insights } = await axios.get(`${graph()}/${mediaId}/insights`, {
        timeout: PROVIDER_TIMEOUT_MS,
        params: { metric: "views,shares,saved", access_token: accessToken },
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
    if (err?.response?.data?.error?.code === 190 || err?.response?.status === 401) {
      throw new InstagramAuthError("Accès Instagram refusé, reconnectez le compte");
    }
    throw err;
  }
};
