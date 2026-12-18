import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axios from "axios";
import {
  FacebookAuthError,
  exchangeFacebookCode,
  getFacebookAuthUrl,
  listFacebookPages,
  publishToFacebook,
  verifyFacebookState,
} from "../../services/providers/facebook.js";
import { ProviderAuthError } from "../../services/providers/errors.js";
import { LinkedInAuthError } from "../../services/providers/linkedin.js";
import { encryptToken } from "../../utils/tokenCrypto.js";
import jwt from "jsonwebtoken";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, true);

const GRAPH = "https://graph.facebook.com/v26.0";
const page = { providerAccountId: "page-1", accessToken: encryptToken("page-token") };
const graphError = (code: number, status = 400) =>
  Object.assign(new Error("Graph error"), {
    response: { status, data: { error: { code, message: "Error validating access token" } } },
  });

beforeEach(() => {
  process.env.FACEBOOK_APP_ID = "app-id";
  process.env.FACEBOOK_APP_SECRET = "app-secret";
  process.env.FACEBOOK_REDIRECT_URI = "http://api.test/api/oauth/facebook/callback";
  delete process.env.FACEBOOK_CONFIG_ID;
  delete process.env.FACEBOOK_API_VERSION;
  mockedAxios.get.mockReset();
  mockedAxios.post.mockReset();
});
afterEach(() => {
  delete process.env.FACEBOOK_CONFIG_ID;
});

describe("Facebook OAuth", () => {
  it("asks for the Page permissions, with a state naming the user and return origin", () => {
    const url = new URL(getFacebookAuthUrl("user-1", "http://app.test"));
    expect(url.origin + url.pathname).toBe("https://www.facebook.com/v26.0/dialog/oauth");
    expect(url.searchParams.get("client_id")).toBe("app-id");
    expect(url.searchParams.get("redirect_uri")).toBe("http://api.test/api/oauth/facebook/callback");
    expect(url.searchParams.get("scope")).toBe(
      "pages_show_list,pages_manage_posts,pages_read_engagement,business_management",
    );
    expect(verifyFacebookState(url.searchParams.get("state")!)).toMatchObject({
      uid: "user-1",
      origin: "http://app.test",
    });
  });

  it("sends the Facebook Login for Business configuration instead of scopes when set", () => {
    process.env.FACEBOOK_CONFIG_ID = "config-9";
    const url = new URL(getFacebookAuthUrl("user-1", "http://app.test"));
    expect(url.searchParams.get("config_id")).toBe("config-9");
    expect(url.searchParams.get("scope")).toBeNull();
  });

  it("refuses a state made for another purpose", () => {
    const state = jwt.sign({ uid: "u", origin: "o", purpose: "linkedin-connect" }, process.env.JWT_SECRET!);
    expect(() => verifyFacebookState(state)).toThrow();
  });

  it("trades the code for a long-lived user token", async () => {
    mockedAxios.get
      .mockResolvedValueOnce({ data: { access_token: "short" } })
      .mockResolvedValueOnce({ data: { access_token: "long" } });

    expect(await exchangeFacebookCode("the-code")).toBe("long");
    expect(mockedAxios.get.mock.calls[0][1]).toMatchObject({
      params: { code: "the-code", client_id: "app-id", client_secret: "app-secret" },
    });
    expect(mockedAxios.get.mock.calls[1][1]).toMatchObject({
      params: { grant_type: "fb_exchange_token", fb_exchange_token: "short" },
    });
  });

  it("lists the user's Pages with their own tokens", async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: {
        data: [
          { id: "p1", name: "Boutique Awa", access_token: "t1", picture: { data: { url: "http://img/p1" } } },
          { id: "p2", name: "Atelier", access_token: "t2" },
        ],
      },
    });

    expect(await listFacebookPages("long")).toEqual([
      { id: "p1", name: "Boutique Awa", accessToken: "t1", picture: "http://img/p1" },
      { id: "p2", name: "Atelier", accessToken: "t2", picture: undefined },
    ]);
    expect(mockedAxios.get.mock.calls[0][0]).toBe(`${GRAPH}/me/accounts`);
  });
});

describe("publishToFacebook", () => {
  it("posts text to the Page's feed with the Page token", async () => {
    mockedAxios.post.mockResolvedValueOnce({ data: { id: "page-1_42" } });

    const id = await publishToFacebook(page, { content: "Bonjour (tous)" });

    expect(id).toBe("page-1_42");
    expect(mockedAxios.post).toHaveBeenCalledWith(`${GRAPH}/page-1/feed`, null, {
      params: { message: "Bonjour (tous)", access_token: "page-token" },
    });
  });

  it("posts an image as a photo with the text as its caption", async () => {
    mockedAxios.post.mockResolvedValueOnce({ data: { id: "photo-7", post_id: "page-1_43" } });

    const id = await publishToFacebook(page, {
      content: "Nouveauté",
      mediaUrl: "https://res.cloudinary.com/x/image/upload/a.jpg",
      mediaType: "image",
    });

    expect(id).toBe("page-1_43");
    expect(mockedAxios.post).toHaveBeenCalledWith(`${GRAPH}/page-1/photos`, null, {
      params: {
        url: "https://res.cloudinary.com/x/image/upload/a.jpg",
        caption: "Nouveauté",
        access_token: "page-token",
      },
    });
  });

  it("publishes the Facebook version of the text when there is one", async () => {
    mockedAxios.post.mockResolvedValueOnce({ data: { id: "page-1_44" } });

    await publishToFacebook(page, { content: "Principal", variants: { facebook: "Version Facebook" } });

    expect(mockedAxios.post).toHaveBeenCalledWith(`${GRAPH}/page-1/feed`, null, {
      params: { message: "Version Facebook", access_token: "page-token" },
    });
  });

  it("reports a revoked token as an auth error, like LinkedIn's", async () => {
    mockedAxios.post.mockRejectedValueOnce(graphError(190));

    const error = await publishToFacebook(page, { content: "x" }).catch((e) => e);

    expect(error).toBeInstanceOf(FacebookAuthError);
    expect(error).toBeInstanceOf(ProviderAuthError);
    expect(new LinkedInAuthError("x")).toBeInstanceOf(ProviderAuthError);
  });

  it("explains other Graph errors in their own words", async () => {
    mockedAxios.post.mockRejectedValueOnce(
      Object.assign(new Error("x"), {
        response: { status: 400, data: { error: { code: 100, message: "Invalid parameter" } } },
      }),
    );

    await expect(publishToFacebook(page, { content: "x" })).rejects.toThrow("Facebook : Invalid parameter");
  });

  it("does not post videos yet", async () => {
    await expect(
      publishToFacebook(page, { content: "x", mediaUrl: "https://v.mp4", mediaType: "video" }),
    ).rejects.toThrow("Les vidéos ne sont pas encore prises en charge sur Facebook");
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });
});
