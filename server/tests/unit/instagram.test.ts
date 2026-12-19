import { beforeEach, describe, expect, it, vi } from "vitest";
import axios from "axios";
import jwt from "jsonwebtoken";
import {
  InstagramAuthError,
  exchangeInstagramCode,
  getInstagramAuthUrl,
  getInstagramProfile,
  getInstagramMediaStats,
  instagramImageUrl,
  publishToInstagram,
  refreshInstagramToken,
  verifyInstagramState,
} from "../../services/providers/instagram.js";
import { ProviderAuthError } from "../../services/providers/errors.js";
import { encryptToken } from "../../utils/tokenCrypto.js";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, true);

const GRAPH = "https://graph.instagram.com/v26.0";
const IMAGE = "https://res.cloudinary.com/demo/image/upload/v1/ai-generations/a.png";
const DAY = 86_400_000;

const account = (overrides: Record<string, unknown> = {}) => ({
  providerAccountId: "ig-1",
  accessToken: encryptToken("ig-token"),
  tokenExpiresAt: new Date(Date.now() + 50 * DAY),
  save: vi.fn(),
  ...overrides,
});

beforeEach(() => {
  process.env.INSTAGRAM_APP_ID = "ig-app";
  process.env.INSTAGRAM_APP_SECRET = "ig-secret";
  process.env.INSTAGRAM_REDIRECT_URI = "http://api.test/api/oauth/instagram/callback";
  delete process.env.INSTAGRAM_API_VERSION;
  mockedAxios.get.mockReset();
  mockedAxios.post.mockReset();
});

const SCOPES = "instagram_business_basic,instagram_business_content_publish,instagram_business_manage_insights";
const graphError = (code: number) =>
  Object.assign(new Error("Graph error"), { response: { status: 400, data: { error: { code, message: "Invalid token" } } } });

describe("Instagram OAuth (Instagram Login)", () => {
  it("opens Instagram's authorize page with the three permissions and a signed state", () => {
    const url = new URL(getInstagramAuthUrl("user-1", "http://app.test"));
    expect(url.origin + url.pathname).toBe("https://www.instagram.com/oauth/authorize");
    expect(url.searchParams.get("client_id")).toBe("ig-app");
    expect(url.searchParams.get("redirect_uri")).toBe("http://api.test/api/oauth/instagram/callback");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("scope")).toBe(SCOPES);
    expect(verifyInstagramState(url.searchParams.get("state")!)).toMatchObject({
      uid: "user-1",
      origin: "http://app.test",
    });
  });

  it("refuses a state made for another network", () => {
    const state = jwt.sign({ uid: "u", origin: "o", purpose: "facebook-connect" }, process.env.JWT_SECRET!);
    expect(() => verifyInstagramState(state)).toThrow();
  });

  it("trades the code for a 60-day token", async () => {
    mockedAxios.post.mockResolvedValueOnce({ data: { access_token: "short", user_id: 1789 } });
    mockedAxios.get.mockResolvedValueOnce({ data: { access_token: "long", token_type: "bearer", expires_in: 5_184_000 } });

    const { accessToken, expiresAt } = await exchangeInstagramCode("the-code");

    expect(accessToken).toBe("long");
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now() + 59 * DAY);
    const [url, body] = mockedAxios.post.mock.calls[0];
    expect(url).toBe("https://api.instagram.com/oauth/access_token");
    expect(Object.fromEntries(body as URLSearchParams)).toEqual({
      client_id: "ig-app",
      client_secret: "ig-secret",
      grant_type: "authorization_code",
      redirect_uri: "http://api.test/api/oauth/instagram/callback",
      code: "the-code",
    });
    expect(mockedAxios.get).toHaveBeenCalledWith("https://graph.instagram.com/access_token", {
      params: { grant_type: "ig_exchange_token", client_secret: "ig-secret", access_token: "short" },
      timeout: 15_000,
    });
    expect(mockedAxios.post.mock.calls[0][2]).toEqual({ timeout: 15_000 });
  });

  it("reads the token and the account in the list form Instagram's documentation shows", async () => {
    mockedAxios.post.mockResolvedValueOnce({ data: { data: [{ access_token: "short", user_id: "1789", permissions: "x" }] } });
    mockedAxios.get
      .mockResolvedValueOnce({ data: { access_token: "long", expires_in: 5_184_000 } })
      .mockResolvedValueOnce({ data: { data: [{ user_id: "1789", username: "boutique.awa" }] } });

    await exchangeInstagramCode("c");
    expect((mockedAxios.get.mock.calls[0][1] as any).params.access_token).toBe("short");
    expect(await getInstagramProfile("long")).toEqual({ id: "1789", username: "boutique.awa", picture: undefined });
  });

  it('drops the "#_" Instagram adds to the code', async () => {
    mockedAxios.post.mockResolvedValueOnce({ data: { access_token: "short" } });
    mockedAxios.get.mockResolvedValueOnce({ data: { access_token: "long", expires_in: 5_184_000 } });

    await exchangeInstagramCode("abc#_");

    expect((mockedAxios.post.mock.calls[0][1] as URLSearchParams).get("code")).toBe("abc");
  });

  it("reads the professional account", async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: { id: "app-scoped", user_id: 1789, username: "boutique.awa", profile_picture_url: "https://pic.test/a.jpg" },
    });

    expect(await getInstagramProfile("long")).toEqual({
      id: "1789",
      username: "boutique.awa",
      picture: "https://pic.test/a.jpg",
    });
    expect(mockedAxios.get).toHaveBeenCalledWith(`${GRAPH}/me`, {
      params: { fields: "user_id,username,profile_picture_url", access_token: "long" },
      timeout: 15_000,
    });
  });

  it("renews a token, and reports a refused one as an auth error", async () => {
    mockedAxios.get.mockResolvedValueOnce({ data: { access_token: "renewed", expires_in: 5_184_000 } });

    const renewed = await refreshInstagramToken("long");

    expect(renewed.accessToken).toBe("renewed");
    expect(renewed.expiresAt.getTime()).toBeGreaterThan(Date.now() + 59 * DAY);
    expect(mockedAxios.get).toHaveBeenCalledWith("https://graph.instagram.com/refresh_access_token", {
      params: { grant_type: "ig_refresh_token", access_token: "long" },
      timeout: 15_000,
    });

    mockedAxios.get.mockRejectedValueOnce(graphError(190));
    await expect(refreshInstagramToken("long")).rejects.toBeInstanceOf(InstagramAuthError);
    mockedAxios.get.mockRejectedValueOnce(Object.assign(new Error("401"), { response: { status: 401 } }));
    await expect(refreshInstagramToken("long")).rejects.toBeInstanceOf(InstagramAuthError);
  });

  it("reads the 60-day and renewed tokens in the list form too, and counts 60 days when Instagram gives no duration", async () => {
    mockedAxios.post.mockResolvedValueOnce({ data: { access_token: "short" } });
    mockedAxios.get.mockResolvedValueOnce({ data: { data: [{ access_token: "long" }] } });

    const long = await exchangeInstagramCode("c");
    expect(long.accessToken).toBe("long");
    expect(long.expiresAt.getTime()).toBeGreaterThan(Date.now() + 59 * DAY);

    mockedAxios.get.mockResolvedValueOnce({ data: { data: [{ access_token: "renewed", expires_in: 5_184_000 }] } });
    expect((await refreshInstagramToken("long")).accessToken).toBe("renewed");
  });
});

describe("instagramImageUrl", () => {
  it("asks Cloudinary for a JPEG Instagram accepts, padding images too tall or too wide", () => {
    expect(instagramImageUrl(IMAGE)).toBe(
      "https://res.cloudinary.com/demo/image/upload/" +
        "if_ar_lt_0.8/c_pad,ar_4:5,b_white/if_end/" +
        "if_ar_gt_1.91/c_pad,ar_1.91,b_white/if_end/" +
        "c_limit,w_1440/f_jpg,q_auto/v1/ai-generations/a.png",
    );
  });
});

describe("publishToInstagram", () => {
  it("captions with the Instagram version of the text when there is one", async () => {
    mockedAxios.post
      .mockResolvedValueOnce({ data: { id: "container-2" } })
      .mockResolvedValueOnce({ data: { id: "media-10" } });
    mockedAxios.get.mockResolvedValueOnce({ data: { status_code: "FINISHED" } });

    await publishToInstagram(account(), {
      content: "Principal",
      variants: { instagram: "Version Instagram ✨" },
      mediaUrl: IMAGE,
      mediaType: "image",
    });

    expect(mockedAxios.post.mock.calls[0][2]).toMatchObject({ params: { caption: "Version Instagram ✨" } });
  });

  it("creates a container with the converted image and caption, then publishes it", async () => {
    mockedAxios.post
      .mockResolvedValueOnce({ data: { id: "container-1" } })
      .mockResolvedValueOnce({ data: { id: "media-9" } });
    mockedAxios.get.mockResolvedValueOnce({ data: { status_code: "FINISHED" } });

    const id = await publishToInstagram(account(), { content: "Nouveauté #wax", mediaUrl: IMAGE, mediaType: "image" });

    expect(id).toBe("media-9");
    expect(mockedAxios.post.mock.calls[0]).toEqual([
      `${GRAPH}/ig-1/media`,
      null,
      { params: { image_url: instagramImageUrl(IMAGE), caption: "Nouveauté #wax", access_token: "ig-token" }, timeout: 15_000 },
    ]);
    expect(mockedAxios.get.mock.calls[0]).toEqual([
      `${GRAPH}/container-1`,
      { params: { fields: "status_code", access_token: "ig-token" }, timeout: 15_000 },
    ]);
    expect(mockedAxios.post.mock.calls[1]).toEqual([
      `${GRAPH}/ig-1/media_publish`,
      null,
      { params: { creation_id: "container-1", access_token: "ig-token" }, timeout: 15_000 },
    ]);
  });

  it("waits while Instagram prepares the image", async () => {
    mockedAxios.post
      .mockResolvedValueOnce({ data: { id: "container-1" } })
      .mockResolvedValueOnce({ data: { id: "media-9" } });
    mockedAxios.get
      .mockResolvedValueOnce({ data: { status_code: "IN_PROGRESS" } })
      .mockResolvedValueOnce({ data: { status_code: "FINISHED" } });

    const id = await publishToInstagram(account(), { content: "x", mediaUrl: IMAGE, mediaType: "image" }, { pollMs: 0 });

    expect(id).toBe("media-9");
    expect(mockedAxios.get).toHaveBeenCalledTimes(2);
  });

  it("gives up when Instagram cannot use the image", async () => {
    mockedAxios.post.mockResolvedValueOnce({ data: { id: "container-1" } });
    mockedAxios.get.mockResolvedValueOnce({ data: { status_code: "ERROR" } });

    await expect(
      publishToInstagram(account(), { content: "x", mediaUrl: IMAGE, mediaType: "image" }),
    ).rejects.toThrow("Instagram n'a pas pu utiliser l'image");
    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
  });

  it("needs an image, and does not post videos yet", async () => {
    await expect(publishToInstagram(account(), { content: "x" })).rejects.toThrow(
      "Instagram exige une image",
    );
    await expect(
      publishToInstagram(account(), { content: "x", mediaUrl: "https://v.mp4", mediaType: "video" }),
    ).rejects.toThrow("Les vidéos ne sont pas encore prises en charge sur Instagram");
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it("reports an expired or revoked token as an auth error", async () => {
    await expect(
      publishToInstagram(account({ tokenExpiresAt: new Date(Date.now() - 1000) }), {
        content: "x",
        mediaUrl: IMAGE,
      }),
    ).rejects.toBeInstanceOf(InstagramAuthError);

    mockedAxios.post.mockRejectedValueOnce(
      Object.assign(new Error("x"), {
        response: { status: 400, data: { error: { code: 190, message: "Invalid OAuth access token" } } },
      }),
    );
    const error = await publishToInstagram(account(), { content: "x", mediaUrl: IMAGE }).catch((e) => e);
    expect(error).toBeInstanceOf(InstagramAuthError);
    expect(error).toBeInstanceOf(ProviderAuthError);
  });
});

describe("getInstagramMediaStats", () => {
  const graphError = (code: number, status = 400) =>
    Object.assign(new Error("Graph error"), { response: { status, data: { error: { code, message: "x" } } } });

  it("reads likes, comments, views, shares and saves of a media", async () => {
    mockedAxios.get
      .mockResolvedValueOnce({ data: { like_count: 30, comments_count: 4 } })
      .mockResolvedValueOnce({
        data: {
          data: [
            { name: "views", values: [{ value: 900 }] },
            { name: "shares", values: [{ value: 5 }] },
            { name: "saved", values: [{ value: 7 }] },
          ],
        },
      });

    const stats = await getInstagramMediaStats(account(), "media-9");

    expect(stats).toEqual({ views: 900, reactions: 30, comments: 4, shares: 5, saves: 7 });
    expect(mockedAxios.get.mock.calls[0]).toEqual([
      `${GRAPH}/media-9`,
      { params: { fields: "like_count,comments_count", access_token: "ig-token" }, timeout: 15_000 },
    ]);
    expect(mockedAxios.get.mock.calls[1]).toEqual([
      `${GRAPH}/media-9/insights`,
      { params: { metric: "views,shares,saved", access_token: "ig-token" }, timeout: 15_000 },
    ]);
  });

  it("keeps likes and comments when insights are not allowed yet", async () => {
    mockedAxios.get
      .mockResolvedValueOnce({ data: { like_count: 30, comments_count: 4 } })
      .mockRejectedValueOnce(graphError(10, 403));

    expect(await getInstagramMediaStats(account(), "m")).toEqual({
      views: null, reactions: 30, comments: 4, shares: null, saves: null,
    });
  });

  it("fails, instead of forgetting the insights, when Meta errs", async () => {
    mockedAxios.get
      .mockResolvedValueOnce({ data: { like_count: 30, comments_count: 4 } })
      .mockRejectedValueOnce(Object.assign(new Error("boom"), { response: { status: 500, data: {} } }));

    await expect(getInstagramMediaStats(account(), "m")).rejects.toThrow();
  });

  it("reports a revoked token as an auth error", async () => {
    mockedAxios.get.mockRejectedValueOnce(graphError(190));

    await expect(getInstagramMediaStats(account(), "m")).rejects.toBeInstanceOf(InstagramAuthError);
  });
});
