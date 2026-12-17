import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { Account } from "../../models/Account.js";
import {
  exchangeLinkedInCode,
  getLinkedInAuthUrl,
  getLinkedInProfile,
} from "../../services/providers/linkedin.js";
import { decryptToken } from "../../utils/tokenCrypto.js";
import { createUser } from "../helpers.js";

vi.mock("../../services/providers/linkedin.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/providers/linkedin.js")>()),
  exchangeLinkedInCode: vi.fn(),
  getLinkedInProfile: vi.fn(),
}));

const stateFor = (userId: string) =>
  new URL(getLinkedInAuthUrl(userId, "http://app.test")).searchParams.get("state")!;

beforeEach(() => {
  process.env.LINKEDIN_CLIENT_ID = "client-id";
  process.env.LINKEDIN_CLIENT_SECRET = "client-secret";
  process.env.LINKEDIN_REDIRECT_URI = "http://api.test/api/oauth/linkedin/callback";
  vi.mocked(exchangeLinkedInCode).mockResolvedValue({
    accessToken: "member-token",
    expiresAt: new Date(Date.now() + 60 * 86_400_000),
  });
  vi.mocked(getLinkedInProfile).mockResolvedValue({
    id: "member-42",
    name: "Awa Diallo",
    picture: "https://media.test/awa.jpg",
  });
});

describe("GET /api/oauth/linkedin/url", () => {
  it("sends the user straight to LinkedIn when the app is configured", async () => {
    const { auth } = await createUser();
    const res = await request(app)
      .get("/api/oauth/linkedin/url")
      .set("Authorization", auth)
      .set("Origin", "http://app.test");

    expect(res.status).toBe(200);
    expect(res.body.url).toMatch(/^https:\/\/www\.linkedin\.com\/oauth\/v2\/authorization\?/);
  });
});

describe("GET /api/oauth/linkedin/callback", () => {
  it("saves the account with an encrypted token and returns to the app", async () => {
    const { user } = await createUser();

    const res = await request(app)
      .get("/api/oauth/linkedin/callback")
      .query({ code: "auth-code", state: stateFor(String(user._id)) });

    expect(res.status).toBe(302);
    const location = new URL(res.headers.location);
    expect(location.origin + location.pathname).toBe("http://app.test/accounts");
    expect(location.searchParams.get("connected")).toBe("linkedin");
    expect(location.searchParams.get("sync")).toBe("false");

    const saved = await Account.findOne({ user: user._id }).select("+accessToken");
    expect(saved).toMatchObject({
      platform: "linkedin",
      provider: "direct",
      providerAccountId: "member-42",
      handle: "Awa Diallo",
      status: "connected",
    });
    expect(saved?.accessToken).not.toBe("member-token");
    expect(decryptToken(saved!.accessToken!)).toBe("member-token");
  });

  it("updates the same account when the member reconnects", async () => {
    const { user } = await createUser();
    const state = stateFor(String(user._id));

    await request(app).get("/api/oauth/linkedin/callback").query({ code: "a", state });
    await request(app).get("/api/oauth/linkedin/callback").query({ code: "b", state });

    expect(await Account.countDocuments({ user: user._id })).toBe(1);
  });

  it("refuses an invalid state without saving anything", async () => {
    const res = await request(app)
      .get("/api/oauth/linkedin/callback")
      .query({ code: "auth-code", state: "forged" });

    expect(res.status).toBe(400);
    expect(await Account.countDocuments()).toBe(0);
    expect(exchangeLinkedInCode).not.toHaveBeenCalled();
  });

  it("returns to the app with the reason when the member refuses access", async () => {
    const { user } = await createUser();

    const res = await request(app).get("/api/oauth/linkedin/callback").query({
      error: "user_cancelled_authorize",
      error_description: "The member refused",
      state: stateFor(String(user._id)),
    });

    expect(res.status).toBe(302);
    expect(new URL(res.headers.location).searchParams.get("error")).toBe("The member refused");
    expect(await Account.countDocuments()).toBe(0);
  });

  it("returns to the app with an error when LinkedIn fails", async () => {
    const { user } = await createUser();
    vi.mocked(exchangeLinkedInCode).mockRejectedValue(new Error("LinkedIn down"));

    const res = await request(app)
      .get("/api/oauth/linkedin/callback")
      .query({ code: "auth-code", state: stateFor(String(user._id)) });

    expect(res.status).toBe(302);
    expect(new URL(res.headers.location).searchParams.get("error")).toMatch(/échoué/);
  });
});
