import { beforeEach, describe, expect, it, vi } from "vitest";
import axios from "axios";
import jwt from "jsonwebtoken";
import {
  LinkedInAuthError,
  escapeLittleText,
  exchangeLinkedInCode,
  getLinkedInAuthUrl,
  getLinkedInProfile,
  publishToLinkedIn,
  verifyLinkedInState,
} from "../../services/providers/linkedin.js";
import { encryptToken } from "../../utils/tokenCrypto.js";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, true);

const account = (overrides: Record<string, unknown> = {}) => ({
  providerAccountId: "abc123",
  accessToken: encryptToken("member-token"),
  tokenExpiresAt: new Date(Date.now() + 86_400_000),
  ...overrides,
});

describe("escapeLittleText", () => {
  it("escapes LinkedIn's reserved characters but keeps hashtags", () => {
    expect(escapeLittleText("Hi (all) @me *x* a_b [y] {z} <w> ~ | \\ #tag")).toBe(
      "Hi \\(all\\) \\@me \\*x\\* a\\_b \\[y\\] \\{z\\} \\<w\\> \\~ \\| \\\\ #tag",
    );
  });
});

describe("OAuth state", () => {
  beforeEach(() => {
    process.env.LINKEDIN_CLIENT_ID = "client-id";
    process.env.LINKEDIN_REDIRECT_URI = "http://api.test/api/oauth/linkedin/callback";
  });

  it("builds an authorization URL whose state names the user and return origin", () => {
    const url = new URL(getLinkedInAuthUrl("user-1", "http://app.test"));
    expect(url.origin + url.pathname).toBe("https://www.linkedin.com/oauth/v2/authorization");
    expect(url.searchParams.get("scope")).toBe("openid profile w_member_social");
    expect(url.searchParams.get("client_id")).toBe("client-id");

    const state = verifyLinkedInState(url.searchParams.get("state")!);
    expect(state).toMatchObject({ uid: "user-1", origin: "http://app.test" });
  });

  it("rejects a token signed for another purpose", () => {
    const loginToken = jwt.sign({ id: "user-1" }, process.env.JWT_SECRET!);
    expect(() => verifyLinkedInState(loginToken)).toThrow();
  });

  it("rejects a forged state", () => {
    const forged = jwt.sign({ uid: "u", purpose: "linkedin-connect" }, "other-secret");
    expect(() => verifyLinkedInState(forged)).toThrow();
  });
});

describe("publishToLinkedIn", () => {
  it("publishes the LinkedIn version of the text when there is one", async () => {
    mockedAxios.post.mockResolvedValueOnce({ headers: { "x-restli-id": "urn:li:share:2" } });

    await publishToLinkedIn(account(), { content: "Principal", variants: new Map([["linkedin", "Version LinkedIn"]]) });

    const [, body] = mockedAxios.post.mock.calls[0] as any[];
    expect(body.commentary).toBe("Version LinkedIn");
  });

  it("publishes a text post as the member and returns the post URN", async () => {
    mockedAxios.post.mockResolvedValueOnce({ headers: { "x-restli-id": "urn:li:share:1" } });

    const urn = await publishToLinkedIn(account(), { content: "Bonjour (test) #news" });

    expect(urn).toBe("urn:li:share:1");
    const [url, body, config] = mockedAxios.post.mock.calls[0] as any[];
    expect(url).toBe("https://api.linkedin.com/rest/posts");
    expect(body).toMatchObject({
      author: "urn:li:person:abc123",
      commentary: "Bonjour \\(test\\) #news",
      visibility: "PUBLIC",
      lifecycleState: "PUBLISHED",
    });
    expect(body.content).toBeUndefined();
    expect(config.headers).toMatchObject({
      Authorization: "Bearer member-token",
      "X-Restli-Protocol-Version": "2.0.0",
    });
    expect(config.headers["LinkedIn-Version"]).toMatch(/^\d{6}$/);
  });

  it("uploads the image first and attaches it to the post", async () => {
    mockedAxios.post
      .mockResolvedValueOnce({
        data: { value: { uploadUrl: "https://upload.test/1", image: "urn:li:image:9" } },
      })
      .mockResolvedValueOnce({ headers: { "x-restli-id": "urn:li:share:2" } });
    mockedAxios.get.mockResolvedValueOnce({ data: Buffer.from("png") });
    mockedAxios.put.mockResolvedValueOnce({});

    await publishToLinkedIn(account(), {
      content: "Avec image",
      mediaUrl: "https://cdn.test/a.png",
      mediaType: "image",
    });

    expect(mockedAxios.post.mock.calls[0][1]).toEqual({
      initializeUploadRequest: { owner: "urn:li:person:abc123" },
    });
    expect(mockedAxios.get).toHaveBeenCalledWith("https://cdn.test/a.png", {
      responseType: "arraybuffer",
      timeout: 60_000,
    });
    expect(mockedAxios.put.mock.calls[0][0]).toBe("https://upload.test/1");
    expect((mockedAxios.post.mock.calls[1][1] as any).content).toEqual({
      media: { id: "urn:li:image:9" },
    });
  });

  it("refuses videos for now, without calling LinkedIn", async () => {
    await expect(
      publishToLinkedIn(account(), {
        content: "x",
        mediaUrl: "https://cdn.test/v.mp4",
        mediaType: "video",
      }),
    ).rejects.toThrow(/vidéos/);
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it("fails with an auth error when the token has expired", async () => {
    await expect(
      publishToLinkedIn(account({ tokenExpiresAt: new Date(Date.now() - 1000) }), {
        content: "x",
      }),
    ).rejects.toBeInstanceOf(LinkedInAuthError);
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it("turns a 401 from LinkedIn into an auth error", async () => {
    mockedAxios.post.mockRejectedValueOnce({ response: { status: 401 } });
    await expect(publishToLinkedIn(account(), { content: "x" })).rejects.toBeInstanceOf(
      LinkedInAuthError,
    );
  });

  it("lets other LinkedIn errors through unchanged", async () => {
    const error = { response: { status: 500, data: { message: "boom" } } };
    mockedAxios.post.mockRejectedValueOnce(error);
    await expect(publishToLinkedIn(account(), { content: "x" })).rejects.toBe(error);
  });
});

describe("waiting for LinkedIn", () => {
  it("never waits more than 15 seconds for a call, or 60 seconds for moving an image", async () => {
    mockedAxios.post.mockImplementation(async (url: string) =>
      url.includes("initializeUpload")
        ? { data: { value: { uploadUrl: "https://upload.test/1", image: "urn:li:image:9" } } }
        : { data: { access_token: "t", expires_in: 3600 }, headers: { "x-restli-id": "urn:li:share:2" } },
    );
    mockedAxios.get.mockResolvedValue({ data: { sub: "abc123", name: "Awa" } });
    mockedAxios.put.mockResolvedValue({});

    await exchangeLinkedInCode("c");
    await getLinkedInProfile("t");
    await publishToLinkedIn(account(), { content: "Avec image", mediaUrl: "https://cdn.test/a.png", mediaType: "image" });

    const last = (call: unknown[]) => call[call.length - 1];
    const apiCalls = [...mockedAxios.post.mock.calls, mockedAxios.get.mock.calls[0]];
    expect(apiCalls).toHaveLength(4);
    for (const call of apiCalls) expect(last(call)).toMatchObject({ timeout: 15_000 });
    const imageCalls = [mockedAxios.get.mock.calls[1], ...mockedAxios.put.mock.calls];
    for (const call of imageCalls) expect(last(call)).toMatchObject({ timeout: 60_000 });
  });
});
