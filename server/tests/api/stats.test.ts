import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { Post } from "../../models/Post.js";
import { Generation } from "../../models/Generation.js";
import { Account } from "../../models/Account.js";
import { FacebookAuthError, getFacebookPostStats } from "../../services/providers/facebook.js";
import { getInstagramMediaStats } from "../../services/providers/instagram.js";
import {
  createDirectFacebookAccount,
  createDirectInstagramAccount,
  createPost,
  createUser,
} from "../helpers.js";

vi.mock("../../services/providers/facebook.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/providers/facebook.js")>()),
  getFacebookPostStats: vi.fn(),
}));
vi.mock("../../services/providers/instagram.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/providers/instagram.js")>()),
  getInstagramMediaStats: vi.fn(),
}));

const facebookStats = vi.mocked(getFacebookPostStats);
const instagramStats = vi.mocked(getInstagramMediaStats);
const DAY = 86_400_000;
const FB = { views: 540, reactions: 12, comments: 3, shares: 2, saves: null };
const IG = { views: 900, reactions: 30, comments: 4, shares: 5, saves: 7 };

// A post published `daysAgo` on the given direct accounts
const published = (user: any, accounts: any[], daysAgo = 2, overrides: Record<string, unknown> = {}) =>
  createPost(user, {
    status: "published",
    platforms: accounts.map((a) => a.platform),
    publishedAt: new Date(Date.now() - daysAgo * DAY),
    scheduledFor: new Date(Date.now() - daysAgo * DAY),
    externalPosts: accounts.map((a, i) => ({ platform: a.platform, account: a._id, postId: `${a.platform}-post-${i}` })),
    ...overrides,
  });

describe("statistics", () => {
  beforeEach(() => {
    facebookStats.mockReset().mockResolvedValue(FB);
    instagramStats.mockReset().mockResolvedValue(IG);
  });

  it("reads the figures of recent posts once, then keeps them for 6 hours", async () => {
    const { user, auth } = await createUser();
    const fb = await createDirectFacebookAccount(user);
    const ig = await createDirectInstagramAccount(user);
    const post = await published(user, [fb, ig]);

    const first = await request(app).post("/api/stats/refresh").set("Authorization", auth);
    expect(first.body).toEqual({ refreshed: 2 });
    expect(facebookStats).toHaveBeenCalledWith(expect.objectContaining({ accessToken: expect.any(String) }), "facebook-post-0");
    expect(instagramStats).toHaveBeenCalledWith(expect.anything(), "instagram-post-1");

    const saved = await Post.findById(post._id).lean();
    expect(saved?.externalPosts[0].metrics).toMatchObject({ views: 540, reactions: 12 });
    expect(saved?.externalPosts[1].metricsAt).toBeInstanceOf(Date);

    const second = await request(app).post("/api/stats/refresh").set("Authorization", auth);
    expect(second.body).toEqual({ refreshed: 0 });
  });

  it("leaves old posts and networks without statistics alone", async () => {
    const { user, auth } = await createUser();
    const fb = await createDirectFacebookAccount(user);
    await published(user, [fb], 100);
    await createPost(user, {
      status: "published",
      platforms: ["linkedin"],
      publishedAt: new Date(),
      externalPosts: [{ platform: "linkedin", postId: "urn:li:share:1" }],
    });

    expect((await request(app).post("/api/stats/refresh").set("Authorization", auth)).body).toEqual({ refreshed: 0 });
    const res = await request(app).get("/api/stats?days=90").set("Authorization", auth);
    expect(res.body.posts).toEqual([]);
  });

  it("still saves one network when the other fails", async () => {
    const { user, auth } = await createUser();
    const fb = await createDirectFacebookAccount(user);
    const ig = await createDirectInstagramAccount(user);
    await published(user, [fb, ig]);
    instagramStats.mockRejectedValue(new Error("Meta down"));

    expect((await request(app).post("/api/stats/refresh").set("Authorization", auth)).body).toEqual({ refreshed: 1 });
  });

  it("keeps the saved figures and tries again later when Meta is busy", async () => {
    const { user, auth } = await createUser();
    const fb = await createDirectFacebookAccount(user);
    const post = await published(user, [fb]);
    const old = new Date(Date.now() - 7 * 3_600_000);
    await Post.updateOne(
      { _id: post._id },
      { $set: { "externalPosts.0.metrics": FB, "externalPosts.0.metricsAt": old } },
    );
    facebookStats.mockRejectedValue(new Error("Meta down"));

    await request(app).post("/api/stats/refresh").set("Authorization", auth);
    await request(app).post("/api/stats/refresh").set("Authorization", auth);

    expect(facebookStats).toHaveBeenCalledTimes(2);
    const saved = await Post.findById(post._id).lean();
    expect(saved?.externalPosts[0].metrics).toMatchObject({ views: 540 });
    expect(saved?.externalPosts[0].metricsAt).toEqual(old);
  });

  it("reads with a connected account, never with a disconnected one", async () => {
    const { user, auth } = await createUser();
    const old = await createDirectFacebookAccount(user, { status: "disconnected" });
    await published(user, [old]);

    await request(app).post("/api/stats/refresh").set("Authorization", auth);
    expect(facebookStats).not.toHaveBeenCalled();

    const current = await createDirectFacebookAccount(user);
    await request(app).post("/api/stats/refresh").set("Authorization", auth);
    expect(facebookStats).toHaveBeenCalledTimes(1);
    expect(String(facebookStats.mock.calls[0][0]._id)).toBe(String(current._id));
  });

  it("logs Meta's reason when a read is refused, not only its status", async () => {
    const { user, auth } = await createUser();
    const fb = await createDirectFacebookAccount(user);
    await published(user, [fb]);
    facebookStats.mockRejectedValue(
      Object.assign(new Error("Request failed with status code 400"), {
        response: { status: 400, data: { error: { message: "(#12) deprecated field", code: 12, error_subcode: 33 } } },
      }),
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    await request(app).post("/api/stats/refresh").set("Authorization", auth);

    const line = log.mock.calls.map((c) => c.join(" ")).find((l) => l.includes("Statistiques facebook"));
    log.mockRestore();
    expect(line).toContain("(#12) deprecated field");
    expect(line).toContain("code 12");
    expect(line).toContain("sous-code 33");
  });

  it("waits 6 hours before reading again a post that can't be read", async () => {
    const { user, auth } = await createUser();
    const fb = await createDirectFacebookAccount(user);
    await published(user, [fb]);
    facebookStats.mockRejectedValue(new FacebookAuthError("revoked"));

    await request(app).post("/api/stats/refresh").set("Authorization", auth);
    await request(app).post("/api/stats/refresh").set("Authorization", auth);

    expect(facebookStats).toHaveBeenCalledTimes(1);
  });

  it("reads each post once when two refreshes run together", async () => {
    const { user, auth } = await createUser();
    const fb = await createDirectFacebookAccount(user);
    await published(user, [fb]);

    await Promise.all([
      request(app).post("/api/stats/refresh").set("Authorization", auth),
      request(app).post("/api/stats/refresh").set("Authorization", auth),
    ]);

    expect(facebookStats).toHaveBeenCalledTimes(1);
  });

  it("does not let posts without an account take the places of the others", async () => {
    const { user, auth } = await createUser();
    const fb = await createDirectFacebookAccount(user);
    const ig = await createDirectInstagramAccount(user);
    await published(user, [ig], 3);
    for (let i = 0; i < 41; i++) await published(user, [fb], 1);
    await Account.deleteOne({ _id: fb._id });

    await request(app).post("/api/stats/refresh").set("Authorization", auth);

    expect(instagramStats).toHaveBeenCalledTimes(1);
    expect(facebookStats).not.toHaveBeenCalled();
  });

  it("lists the published posts of the period with their figures and tone", async () => {
    const { user, auth } = await createUser();
    const fb = await createDirectFacebookAccount(user);
    const ig = await createDirectInstagramAccount(user);
    const recent = await published(user, [fb, ig], 1, { content: "Récent" });
    await published(user, [fb], 40, { content: "Ancien" });
    await Generation.create({ user: user._id, prompt: "p", content: "Récent", tone: "Créatif", posts: [recent._id] });
    await request(app).post("/api/stats/refresh").set("Authorization", auth);

    const month = await request(app).get("/api/stats").set("Authorization", auth);
    expect(month.status).toBe(200);
    expect(month.body.days).toBe(30);
    expect(month.body.posts).toHaveLength(1);
    expect(month.body.posts[0]).toMatchObject({
      content: "Récent",
      tone: "Créatif",
      networks: [
        { platform: "facebook", metrics: FB },
        { platform: "instagram", metrics: IG },
      ],
    });

    const quarter = await request(app).get("/api/stats?days=90").set("Authorization", auth);
    expect(quarter.body.posts.map((p: any) => p.content)).toEqual(["Récent", "Ancien"]);
  });

  it("refuses another period", async () => {
    const { auth } = await createUser();
    expect((await request(app).get("/api/stats?days=7").set("Authorization", auth)).status).toBe(400);
  });

  it("shows nobody else's posts", async () => {
    const { user } = await createUser();
    const { auth: otherAuth } = await createUser();
    const fb = await createDirectFacebookAccount(user);
    await published(user, [fb]);

    expect((await request(app).post("/api/stats/refresh").set("Authorization", otherAuth)).body).toEqual({ refreshed: 0 });
    expect((await request(app).get("/api/stats").set("Authorization", otherAuth)).body.posts).toEqual([]);
  });
});
