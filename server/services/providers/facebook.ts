import axios from "axios";
import jwt from "jsonwebtoken";
import { decryptToken } from "../../utils/tokenCrypto.js";
import { PROVIDER_TIMEOUT_MS, ProviderAuthError } from "./errors.js";
import { textFor } from "../variants.js";
import { insightValue, insightsUnavailable, type PostMetrics } from "../stats/metrics.js";

// Direct Facebook integration, for Pages only: Meta's API cannot post on a
// personal profile. A Page token obtained from a long-lived user token does
// not expire; it stops working only if the user removes the app or loses the
// Page, which Graph reports with error code 190.

// business_management: without it, /me/accounts leaves out the Pages owned
// by a business portfolio (Meta Business Suite), which most Pages now are.
// pages_read_user_content: the reactions and comments of the Page's posts
const SCOPES =
  "pages_show_list,pages_manage_posts,pages_read_engagement,pages_read_user_content,business_management,read_insights";

// Each Graph version lives about two years: bump it when Meta retires it.
const apiVersion = () => process.env.FACEBOOK_API_VERSION || "v26.0";
const graph = () => `https://graph.facebook.com/${apiVersion()}`;

export class FacebookAuthError extends ProviderAuthError {}

export type FacebookPage = { id: string; name: string; picture?: string; accessToken: string };

export const isFacebookConfigured = () =>
  Boolean(
    process.env.FACEBOOK_APP_ID &&
      process.env.FACEBOOK_APP_SECRET &&
      process.env.FACEBOOK_REDIRECT_URI,
  );

// The callback arrives without our JWT: the state carries who started the
// connection and where to send them back, signed and short-lived.
export const getFacebookAuthUrl = (userId: string, returnOrigin: string) => {
  const state = jwt.sign(
    { uid: userId, origin: returnOrigin, purpose: "facebook-connect" },
    process.env.JWT_SECRET!,
    { expiresIn: "10m" },
  );
  const params = new URLSearchParams({
    client_id: process.env.FACEBOOK_APP_ID!,
    redirect_uri: process.env.FACEBOOK_REDIRECT_URI!,
    state,
    response_type: "code",
    // Facebook Login for Business sets its permissions in a configuration
    ...(process.env.FACEBOOK_CONFIG_ID
      ? { config_id: process.env.FACEBOOK_CONFIG_ID }
      : { scope: SCOPES }),
  });
  return `https://www.facebook.com/${apiVersion()}/dialog/oauth?${params}`;
};

export const verifyFacebookState = (state: string) => {
  const payload = jwt.verify(state, process.env.JWT_SECRET!) as any;
  if (payload?.purpose !== "facebook-connect") {
    throw new Error("Invalid state");
  }
  return payload as { uid: string; origin: string };
};

// Code → short-lived user token → long-lived one, so the Page tokens derived
// from it do not expire.
export const exchangeFacebookCode = async (code: string) => {
  const app = {
    client_id: process.env.FACEBOOK_APP_ID!,
    client_secret: process.env.FACEBOOK_APP_SECRET!,
  };
  const short = await axios.get(`${graph()}/oauth/access_token`, {
    timeout: PROVIDER_TIMEOUT_MS,
    params: { ...app, redirect_uri: process.env.FACEBOOK_REDIRECT_URI!, code },
  });
  const long = await axios.get(`${graph()}/oauth/access_token`, {
    timeout: PROVIDER_TIMEOUT_MS,
    params: { ...app, grant_type: "fb_exchange_token", fb_exchange_token: short.data.access_token },
  });
  return long.data.access_token as string;
};

export const listFacebookPages = async (userToken: string): Promise<FacebookPage[]> => {
  const { data } = await axios.get(`${graph()}/me/accounts`, {
    timeout: PROVIDER_TIMEOUT_MS,
    params: { fields: "id,name,access_token,picture{url}", limit: 100, access_token: userToken },
  });
  return (data.data ?? []).map((p: any) => ({
    id: p.id,
    name: p.name,
    accessToken: p.access_token,
    picture: p.picture?.data?.url,
  }));
};

// For the logs when no Page comes back: which permissions the user granted
export const grantedFacebookPermissions = async (userToken: string) => {
  const { data } = await axios.get(`${graph()}/me/permissions`, {
    timeout: PROVIDER_TIMEOUT_MS,
    params: { access_token: userToken },
  });
  return (data.data ?? [])
    .filter((p: any) => p.status === "granted")
    .map((p: any) => p.permission as string);
};

// Publishes on the Page and returns Facebook's post id.
export const publishToFacebook = async (account: any, post: any) => {
  if (post.mediaUrl && post.mediaType === "video") {
    throw new Error("Les vidéos ne sont pas encore prises en charge sur Facebook");
  }
  const accessToken = decryptToken(account.accessToken);
  const pageId = account.providerAccountId;

  try {
    if (post.mediaUrl) {
      const { data } = await axios.post(`${graph()}/${pageId}/photos`, null, {
        timeout: PROVIDER_TIMEOUT_MS,
        params: { url: post.mediaUrl, caption: textFor(post, "facebook"), access_token: accessToken },
      });
      return (data.post_id ?? data.id) as string;
    }
    const { data } = await axios.post(`${graph()}/${pageId}/feed`, null, {
      timeout: PROVIDER_TIMEOUT_MS,
      params: { message: textFor(post, "facebook"), access_token: accessToken },
    });
    return data.id as string;
  } catch (err: any) {
    const graphError = err?.response?.data?.error;
    if (graphError?.code === 190 || err?.response?.status === 401) {
      throw new FacebookAuthError("Accès Facebook refusé, reconnectez la Page");
    }
    if (graphError?.message) {
      throw new Error(`Facebook : ${graphError.message}`);
    }
    throw err;
  }
};

// A published post's figures. Views need `read_insights`: without it they
// stay null and the counts are still returned.
export const getFacebookPostStats = async (account: any, postId: string): Promise<PostMetrics> => {
  const accessToken = decryptToken(account.accessToken);
  try {
    const read = (fields: string) => axios.get(`${graph()}/${postId}`, { timeout: PROVIDER_TIMEOUT_MS, params: { fields, access_token: accessToken } });
    let data: any;
    try {
      ({ data } = await read("reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0),shares"));
    } catch (err: any) {
      // Reactions and comments need pages_read_user_content (a Page connected
      // before it was asked for): they stay unknown, the rest is still read
      if (!insightsUnavailable(err) || err?.response?.data?.error?.code === 100) throw err;
      ({ data } = await read("shares"));
    }
    let views: number | null = null;
    try {
      const { data: insights } = await axios.get(`${graph()}/${postId}/insights`, {
        timeout: PROVIDER_TIMEOUT_MS,
        params: { metric: "post_media_view", access_token: accessToken },
      });
      views = insightValue(insights, "post_media_view");
    } catch (err: any) {
      if (!insightsUnavailable(err)) throw err;
    }
    return {
      views,
      reactions: data?.reactions?.summary?.total_count ?? null,
      comments: data?.comments?.summary?.total_count ?? null,
      shares: data?.shares?.count ?? 0,
      saves: null,
    };
  } catch (err: any) {
    if (err?.response?.data?.error?.code === 190 || err?.response?.status === 401) {
      throw new FacebookAuthError("Accès Facebook refusé, reconnectez la Page");
    }
    throw err;
  }
};
