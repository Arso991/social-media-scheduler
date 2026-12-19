import axios from "axios";
import jwt from "jsonwebtoken";
import { decryptToken } from "../../utils/tokenCrypto.js";
import { PROVIDER_TIMEOUT_MS, ProviderAuthError, UPLOAD_TIMEOUT_MS } from "./errors.js";
import { textFor } from "../variants.js";

// Direct LinkedIn integration for personal profiles, using the self-serve
// products "Sign In with LinkedIn using OpenID Connect" and "Share on LinkedIn".
// Member tokens last about 60 days and come without a refresh token: the user
// reconnects when one expires.

const AUTH_URL = "https://www.linkedin.com/oauth/v2/authorization";
const TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken";
const API_URL = "https://api.linkedin.com";
const SCOPES = "openid profile w_member_social";

// LinkedIn requires a dated version on every /rest call and retires each one
// about a year after release: bump it when calls start failing with 426.
const apiVersion = () => process.env.LINKEDIN_API_VERSION || "202611";

export class LinkedInAuthError extends ProviderAuthError {}

export const isLinkedInConfigured = () =>
  Boolean(
    process.env.LINKEDIN_CLIENT_ID &&
      process.env.LINKEDIN_CLIENT_SECRET &&
      process.env.LINKEDIN_REDIRECT_URI,
  );

// The OAuth callback arrives without our JWT, so the state carries who started
// the connection and where to send them back, signed and short-lived.
export const getLinkedInAuthUrl = (userId: string, returnOrigin: string) => {
  const state = jwt.sign(
    { uid: userId, origin: returnOrigin, purpose: "linkedin-connect" },
    process.env.JWT_SECRET!,
    { expiresIn: "10m" },
  );
  const params = new URLSearchParams({
    response_type: "code",
    client_id: process.env.LINKEDIN_CLIENT_ID!,
    redirect_uri: process.env.LINKEDIN_REDIRECT_URI!,
    state,
    scope: SCOPES,
  });
  return `${AUTH_URL}?${params}`;
};

export const verifyLinkedInState = (state: string) => {
  const payload = jwt.verify(state, process.env.JWT_SECRET!) as any;
  if (payload?.purpose !== "linkedin-connect") {
    throw new Error("Invalid state");
  }
  return payload as { uid: string; origin: string };
};

export const exchangeLinkedInCode = async (code: string) => {
  const { data } = await axios.post(
    TOKEN_URL,
    new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: process.env.LINKEDIN_REDIRECT_URI!,
      client_id: process.env.LINKEDIN_CLIENT_ID!,
      client_secret: process.env.LINKEDIN_CLIENT_SECRET!,
    }),
    { headers: { "Content-Type": "application/x-www-form-urlencoded" }, timeout: PROVIDER_TIMEOUT_MS },
  );
  return {
    accessToken: data.access_token as string,
    expiresAt: new Date(Date.now() + Number(data.expires_in) * 1000),
  };
};

export const getLinkedInProfile = async (accessToken: string) => {
  const { data } = await axios.get(`${API_URL}/v2/userinfo`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    timeout: PROVIDER_TIMEOUT_MS,
  });
  return {
    id: data.sub as string,
    name: (data.name as string) || "LinkedIn",
    picture: data.picture as string | undefined,
  };
};

// Post text uses LinkedIn's "little text format": these characters must be
// escaped or the text is cut off. "#" stays as is so hashtags keep working.
export const escapeLittleText = (text: string) =>
  text.replace(/[\\|{}@[\]()<>*_~]/g, "\\$&");

const restHeaders = (accessToken: string) => ({
  Authorization: `Bearer ${accessToken}`,
  "LinkedIn-Version": apiVersion(),
  "X-Restli-Protocol-Version": "2.0.0",
  "Content-Type": "application/json",
});

const uploadImage = async (
  accessToken: string,
  owner: string,
  mediaUrl: string,
) => {
  const init = await axios.post(
    `${API_URL}/rest/images?action=initializeUpload`,
    { initializeUploadRequest: { owner } },
    { headers: restHeaders(accessToken), timeout: PROVIDER_TIMEOUT_MS },
  );
  const { uploadUrl, image } = init.data.value;

  const file = await axios.get(mediaUrl, { responseType: "arraybuffer", timeout: UPLOAD_TIMEOUT_MS });
  await axios.put(uploadUrl, file.data, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/octet-stream",
    },
    maxBodyLength: Infinity,
    timeout: UPLOAD_TIMEOUT_MS,
  });
  return image as string;
};

// Publishes the post on the member's profile and returns LinkedIn's post URN.
export const publishToLinkedIn = async (account: any, post: any) => {
  if (account.tokenExpiresAt && account.tokenExpiresAt <= new Date()) {
    throw new LinkedInAuthError("Accès LinkedIn expiré, reconnectez le compte");
  }
  if (post.mediaUrl && post.mediaType === "video") {
    throw new Error("Les vidéos ne sont pas encore prises en charge sur LinkedIn");
  }

  const accessToken = decryptToken(account.accessToken);
  const author = `urn:li:person:${account.providerAccountId}`;

  try {
    const image = post.mediaUrl
      ? await uploadImage(accessToken, author, post.mediaUrl)
      : undefined;

    const res = await axios.post(
      `${API_URL}/rest/posts`,
      {
        author,
        commentary: escapeLittleText(textFor(post, "linkedin")),
        visibility: "PUBLIC",
        distribution: {
          feedDistribution: "MAIN_FEED",
          targetEntities: [],
          thirdPartyDistributionChannels: [],
        },
        lifecycleState: "PUBLISHED",
        isReshareDisabledByAuthor: false,
        ...(image ? { content: { media: { id: image } } } : {}),
      },
      { headers: restHeaders(accessToken), timeout: PROVIDER_TIMEOUT_MS },
    );
    return res.headers["x-restli-id"] as string;
  } catch (err: any) {
    if (err?.response?.status === 401) {
      throw new LinkedInAuthError("Accès LinkedIn refusé, reconnectez le compte");
    }
    throw err;
  }
};
