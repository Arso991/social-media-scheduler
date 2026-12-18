import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { Account } from "../../models/Account.js";
import { PendingFacebookPages } from "../../models/PendingFacebookPages.js";
import {
  exchangeFacebookCode,
  getFacebookAuthUrl,
  listFacebookPages,
} from "../../services/providers/facebook.js";
import { decryptToken } from "../../utils/tokenCrypto.js";
import { createUser } from "../helpers.js";

vi.mock("../../services/providers/facebook.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/providers/facebook.js")>()),
  exchangeFacebookCode: vi.fn(),
  listFacebookPages: vi.fn(),
  grantedFacebookPermissions: vi.fn(async () => ["pages_show_list"]),
}));

const PAGE_A = { id: "page-a", name: "Boutique Awa", picture: "https://img.test/a.jpg", accessToken: "token-a" };
const PAGE_B = { id: "page-b", name: "Atelier Awa", accessToken: "token-b" };

const stateFor = (userId: string) =>
  new URL(getFacebookAuthUrl(userId, "http://app.test")).searchParams.get("state")!;

const callback = (query: Record<string, string>) =>
  request(app).get("/api/oauth/facebook/callback").query(query);

const back = (res: request.Response) => {
  expect(res.status).toBe(302);
  const url = new URL(res.headers.location);
  expect(url.origin + url.pathname).toBe("http://app.test/accounts");
  return url.searchParams;
};

beforeEach(() => {
  process.env.FACEBOOK_APP_ID = "app-id";
  process.env.FACEBOOK_APP_SECRET = "app-secret";
  process.env.FACEBOOK_REDIRECT_URI = "http://api.test/api/oauth/facebook/callback";
  vi.mocked(exchangeFacebookCode).mockReset().mockResolvedValue("user-token");
  vi.mocked(listFacebookPages).mockReset().mockResolvedValue([PAGE_A]);
});

describe("GET /api/oauth/facebook/url", () => {
  it("sends the user straight to Facebook when the app is configured", async () => {
    const { auth } = await createUser();
    const res = await request(app)
      .get("/api/oauth/facebook/url")
      .set("Authorization", auth)
      .set("Origin", "http://app.test");

    expect(res.status).toBe(200);
    expect(res.body.url).toMatch(/^https:\/\/www\.facebook\.com\/v[\d.]+\/dialog\/oauth\?/);
  });
});

describe("GET /api/oauth/facebook/callback", () => {
  it("connects the only Page, with its token encrypted", async () => {
    const { user } = await createUser();

    const params = back(await callback({ code: "c", state: stateFor(String(user._id)) }));

    expect(params.get("connected")).toBe("facebook");
    expect(params.get("username")).toBe("Boutique Awa");
    expect(params.get("sync")).toBe("false");
    expect(vi.mocked(listFacebookPages)).toHaveBeenCalledWith("user-token");
    const saved = await Account.findOne({ user: user._id }).select("+accessToken");
    expect(saved).toMatchObject({
      platform: "facebook",
      provider: "direct",
      providerAccountId: "page-a",
      handle: "Boutique Awa",
      avatarUrl: "https://img.test/a.jpg",
      status: "connected",
    });
    expect(decryptToken(saved!.accessToken!)).toBe("token-a");
  });

  it("lets the user choose when they manage several Pages", async () => {
    const { user } = await createUser();
    vi.mocked(listFacebookPages).mockResolvedValue([PAGE_A, PAGE_B]);

    const params = back(await callback({ code: "c", state: stateFor(String(user._id)) }));

    const pending = await PendingFacebookPages.findById(params.get("facebookPages"));
    expect(pending?.user.toString()).toBe(String(user._id));
    expect(await Account.countDocuments({ user: user._id })).toBe(0);
  });

  it("explains when the user has no Page", async () => {
    const { user } = await createUser();
    vi.mocked(listFacebookPages).mockResolvedValue([]);

    const params = back(await callback({ code: "c", state: stateFor(String(user._id)) }));

    expect(params.get("error")).toMatch(/Aucune Page Facebook/);
    expect(await Account.countDocuments({ user: user._id })).toBe(0);
  });

  it("returns to the app when the user refuses access", async () => {
    const { user } = await createUser();

    const params = back(
      await callback({ error: "access_denied", error_description: "Permissions error", state: stateFor(String(user._id)) }),
    );

    expect(params.get("error")).toBe("Connexion à Facebook annulée");
    expect(exchangeFacebookCode).not.toHaveBeenCalled();
  });

  it("answers 400 to a forged or expired state", async () => {
    const res = await callback({ code: "c", state: "forged" });
    expect(res.status).toBe(400);
  });

  it("says so when Facebook fails, without a server error", async () => {
    const { user } = await createUser();
    vi.mocked(exchangeFacebookCode).mockRejectedValue(new Error("boom"));

    const params = back(await callback({ code: "c", state: stateFor(String(user._id)) }));
    expect(params.get("error")).toBe("La connexion à Facebook a échoué, réessayez");
  });
});

describe("Choosing a Page", () => {
  const pendingFor = async (userId: unknown) =>
    (await PendingFacebookPages.store(userId, [PAGE_A, PAGE_B]))._id.toString();

  it("lists the Pages without their tokens", async () => {
    const { user, auth } = await createUser();
    const id = await pendingFor(user._id);

    const res = await request(app).get(`/api/oauth/facebook/pages/${id}`).set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { id: "page-a", name: "Boutique Awa", picture: "https://img.test/a.jpg" },
      { id: "page-b", name: "Atelier Awa" },
    ]);
    expect(JSON.stringify(res.body)).not.toContain("token");
  });

  it("connects the chosen Page and forgets the others", async () => {
    const { user, auth } = await createUser();
    const id = await pendingFor(user._id);

    const res = await request(app)
      .post(`/api/oauth/facebook/pages/${id}`)
      .set("Authorization", auth)
      .send({ pageId: "page-b" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ platform: "facebook", handle: "Atelier Awa" });
    expect(res.body.accessToken).toBeUndefined();
    const saved = await Account.findOne({ user: user._id }).select("+accessToken");
    expect(decryptToken(saved!.accessToken!)).toBe("token-b");
    expect(await PendingFacebookPages.countDocuments()).toBe(0);
  });

  it("replaces the Page connected before: one Page per user", async () => {
    const { user, auth } = await createUser();
    await request(app)
      .post(`/api/oauth/facebook/pages/${await pendingFor(user._id)}`)
      .set("Authorization", auth)
      .send({ pageId: "page-a" });

    await request(app)
      .post(`/api/oauth/facebook/pages/${await pendingFor(user._id)}`)
      .set("Authorization", auth)
      .send({ pageId: "page-b" });

    const pages = await Account.find({ user: user._id, platform: "facebook", provider: "direct" });
    expect(pages.map((p) => p.handle)).toEqual(["Atelier Awa"]);
  });

  it("answers 404 for another user's choice, an unknown Page or a malformed id", async () => {
    const { user: other } = await createUser();
    const { user, auth } = await createUser();
    const theirs = await pendingFor(other._id);
    const mine = await pendingFor(user._id);

    expect((await request(app).get(`/api/oauth/facebook/pages/${theirs}`).set("Authorization", auth)).status).toBe(404);
    expect((await request(app).get("/api/oauth/facebook/pages/nope").set("Authorization", auth)).status).toBe(404);
    const unknown = await request(app)
      .post(`/api/oauth/facebook/pages/${mine}`)
      .set("Authorization", auth)
      .send({ pageId: "page-z" });
    expect(unknown.status).toBe(404);
    expect(await Account.countDocuments({ user: user._id })).toBe(0);
  });
});
