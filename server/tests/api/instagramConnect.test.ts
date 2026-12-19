import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { Account } from "../../models/Account.js";
import {
  exchangeInstagramCode,
  getInstagramAuthUrl,
  getInstagramProfile,
} from "../../services/providers/instagram.js";
import { decryptToken } from "../../utils/tokenCrypto.js";
import { createUser } from "../helpers.js";

vi.mock("../../services/providers/instagram.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/providers/instagram.js")>()),
  exchangeInstagramCode: vi.fn(),
  getInstagramProfile: vi.fn(),
}));

const IN_60_DAYS = new Date(Date.now() + 60 * 86_400_000);

const stateFor = (userId: string) =>
  new URL(getInstagramAuthUrl(userId, "http://app.test")).searchParams.get("state")!;

const back = (res: request.Response) => {
  expect(res.status).toBe(302);
  const url = new URL(res.headers.location);
  expect(url.origin + url.pathname).toBe("http://app.test/accounts");
  return url.searchParams;
};

beforeEach(() => {
  process.env.INSTAGRAM_APP_ID = "ig-app";
  process.env.INSTAGRAM_APP_SECRET = "ig-secret";
  process.env.INSTAGRAM_REDIRECT_URI = "http://api.test/api/oauth/instagram/callback";
  vi.mocked(exchangeInstagramCode).mockReset().mockResolvedValue({ accessToken: "ig-token", expiresAt: IN_60_DAYS });
  vi.mocked(getInstagramProfile).mockReset().mockResolvedValue({
    id: "1789",
    username: "boutique.awa",
    picture: "https://pic.test/a.jpg",
  });
});

describe("GET /api/oauth/instagram/url", () => {
  it("sends the user straight to Instagram when the app is configured", async () => {
    const { auth } = await createUser();
    const res = await request(app)
      .get("/api/oauth/instagram/url")
      .set("Authorization", auth)
      .set("Origin", "http://app.test");

    expect(res.status).toBe(200);
    expect(res.body.url).toMatch(/^https:\/\/www\.instagram\.com\/oauth\/authorize\?.*client_id=ig-app/);
  });
});

describe("GET /api/oauth/instagram/callback", () => {
  it("saves the professional account with its encrypted token and expiry", async () => {
    const { user } = await createUser();

    const params = back(
      await request(app).get("/api/oauth/instagram/callback").query({ code: "c", state: stateFor(String(user._id)) }),
    );

    expect(params.get("connected")).toBe("instagram");
    expect(params.get("username")).toBe("boutique.awa");
    expect(params.get("sync")).toBe("false");
    const saved = await Account.findOne({ user: user._id }).select("+accessToken");
    expect(saved).toMatchObject({
      platform: "instagram",
      provider: "direct",
      providerAccountId: "1789",
      handle: "boutique.awa",
      avatarUrl: "https://pic.test/a.jpg",
      status: "connected",
    });
    expect(saved?.tokenExpiresAt?.getTime()).toBe(IN_60_DAYS.getTime());
    expect(decryptToken(saved!.accessToken!)).toBe("ig-token");
  });

  it("replaces the Instagram account connected before: one per user", async () => {
    const { user } = await createUser();
    await request(app).get("/api/oauth/instagram/callback").query({ code: "c", state: stateFor(String(user._id)) });
    vi.mocked(getInstagramProfile).mockResolvedValue({ id: "2000", username: "atelier.awa", picture: undefined });

    await request(app).get("/api/oauth/instagram/callback").query({ code: "c", state: stateFor(String(user._id)) });

    const accounts = await Account.find({ user: user._id, platform: "instagram", provider: "direct" });
    expect(accounts.map((a) => a.handle)).toEqual(["atelier.awa"]);
  });

  it("returns to the app when the user refuses, or when Instagram fails", async () => {
    const { user } = await createUser();
    const refused = back(
      await request(app)
        .get("/api/oauth/instagram/callback")
        .query({ error: "access_denied", state: stateFor(String(user._id)) }),
    );
    expect(refused.get("error")).toBe("Connexion à Instagram annulée");

    vi.mocked(exchangeInstagramCode).mockRejectedValue(new Error("boom"));
    const failed = back(
      await request(app).get("/api/oauth/instagram/callback").query({ code: "c", state: stateFor(String(user._id)) }),
    );
    expect(failed.get("error")).toBe("La connexion à Instagram a échoué, réessayez");
    expect(await Account.countDocuments({ user: user._id })).toBe(0);
  });

  it("asks to switch to a professional account when Instagram refuses a personal one", async () => {
    const { user } = await createUser();
    vi.mocked(getInstagramProfile).mockRejectedValue(
      Object.assign(new Error("Request failed with status code 400"), {
        response: { status: 400, data: { error: { message: "Unsupported request", code: 100 } } },
      }),
    );

    const params = back(
      await request(app).get("/api/oauth/instagram/callback").query({ code: "c", state: stateFor(String(user._id)) }),
    );
    expect(params.get("error")).toMatch(/comptes professionnels \(Entreprise ou Créateur\)/);
    expect(await Account.countDocuments({ user: user._id })).toBe(0);
  });

  it("says the connection failed, not to change the account type, when Instagram cannot be reached", async () => {
    const { user } = await createUser();
    vi.mocked(getInstagramProfile).mockRejectedValue(Object.assign(new Error("timeout"), { code: "ECONNABORTED" }));

    const params = back(
      await request(app).get("/api/oauth/instagram/callback").query({ code: "c", state: stateFor(String(user._id)) }),
    );
    expect(params.get("error")).toBe("La connexion à Instagram a échoué, réessayez");
  });

  it("answers 400 to a forged state", async () => {
    const res = await request(app).get("/api/oauth/instagram/callback").query({ code: "c", state: "forged" });
    expect(res.status).toBe(400);
  });
});
