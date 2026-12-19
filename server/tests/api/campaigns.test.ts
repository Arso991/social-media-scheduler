import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { Campaign } from "../../models/Campaign.js";
import { Post } from "../../models/Post.js";
import { AIUnavailableError, planCampaign } from "../../services/ai/campaignPlanner.js";
import { createPost, createUser } from "../helpers.js";

vi.mock("../../services/ai/campaignPlanner.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/ai/campaignPlanner.js")>()),
  planCampaign: vi.fn(),
}));

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);
const slots = (n: number) => Array.from({ length: n }, (_, i) => inDays(i + 1).toISOString());
const phases = ["teasing", "value", "proof", "cta"];

const body = (overrides: Record<string, unknown> = {}) => ({
  topic: "Lancement de ma boutique de wax à Cotonou",
  tone: "professional",
  platforms: ["linkedin", "facebook"],
  slots: slots(3),
  ...overrides,
});

const createCampaign = async (auth: string, overrides = {}) =>
  request(app).post("/api/campaigns").set("Authorization", auth).send(body(overrides));

describe("POST /api/campaigns", () => {
  beforeEach(() => {
    vi.mocked(planCampaign).mockImplementation(async ({ count }) => ({
      title: "Lancement boutique",
      posts: Array.from({ length: count }, (_, i) => ({
        phase: phases[i % 4],
        angle: `Angle ${i + 1}`,
        content: `Post ${i + 1}`,
      })),
    }));
  });

  it("writes one draft post per slot, in order, linked to the campaign", async () => {
    const { user, auth } = await createUser({ business: { sector: "fashion", description: "Wax" } });
    const requested = body();

    const res = await createCampaign(auth);

    expect(res.status).toBe(201);
    expect(res.body.campaign).toMatchObject({ title: "Lancement boutique", platforms: ["linkedin", "facebook"] });
    expect(planCampaign).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: requested.topic,
        count: 3,
        platforms: ["linkedin", "facebook"],
        business: expect.objectContaining({ sector: "fashion", description: "Wax" }),
      }),
    );
    const posts = await Post.find({ user: user._id }).sort({ scheduledFor: 1 });
    expect(posts.map((p) => [p.content, p.status, p.campaignPhase])).toEqual([
      ["Post 1", "draft", "teasing"],
      ["Post 2", "draft", "value"],
      ["Post 3", "draft", "proof"],
    ]);
    expect(posts.every((p) => String(p.campaign) === res.body.campaign._id)).toBe(true);
  });

  it.each([
    ["an empty topic", { topic: "  " }],
    ["no platform", { platforms: [] }],
    ["an unknown platform", { platforms: ["myspace"] }],
    ["no slot", { slots: [] }],
    ["too many posts", { slots: slots(31) }],
    ["a past date", { slots: [inDays(-1).toISOString()] }],
    ["an invalid date", { slots: ["demain"] }],
  ])("answers 400 for %s, without calling the AI", async (_label, overrides) => {
    const { auth } = await createUser();
    const res = await createCampaign(auth, overrides);
    expect(res.status).toBe(400);
    expect(planCampaign).not.toHaveBeenCalled();
  });

  it("gives each network its own post when each has its own hour", async () => {
    const { user, auth } = await createUser();
    const at = (day: number, hour: number) => {
      const d = inDays(day);
      d.setHours(hour, 0, 0, 0);
      return d.toISOString();
    };
    const perNetwork = [
      { linkedin: at(1, 9), facebook: at(2, 18) },
      { linkedin: at(3, 9), facebook: at(4, 18) },
    ];

    const res = await createCampaign(auth, { slots: perNetwork });

    expect(res.status).toBe(201);
    expect(planCampaign).toHaveBeenCalledWith(expect.objectContaining({ count: 2 }));
    expect(res.body.posts).toHaveLength(4);
    const posts = await Post.find({ user: user._id }).sort({ scheduledFor: 1 });
    expect(posts.map((p) => [p.platforms[0], p.platforms.length, p.content, p.campaignPhase, p.scheduledFor.toISOString()])).toEqual([
      ["linkedin", 1, "Post 1", "teasing", perNetwork[0].linkedin],
      ["facebook", 1, "Post 1", "teasing", perNetwork[0].facebook],
      ["linkedin", 1, "Post 2", "value", perNetwork[1].linkedin],
      ["facebook", 1, "Post 2", "value", perNetwork[1].facebook],
    ]);
    expect(res.body.campaign.startDate).toBe(perNetwork[0].linkedin);
    expect(res.body.campaign.endDate).toBe(perNetwork[1].facebook);
  });

  it.each([
    ["a past date for one network", [{ linkedin: inDays(1).toISOString(), facebook: inDays(-1).toISOString() }]],
    ["networks that are not the campaign's", [{ linkedin: inDays(1).toISOString(), twitter: inDays(2).toISOString() }]],
    ["a missing network", [{ linkedin: inDays(1).toISOString() }]],
    ["slots of both kinds", [inDays(1).toISOString(), { linkedin: inDays(2).toISOString(), facebook: inDays(2).toISOString() }]],
  ])("answers 400 for %s, without calling the AI", async (_label, perNetwork) => {
    const { auth } = await createUser();
    const res = await createCampaign(auth, { slots: perNetwork });
    expect(res.status).toBe(400);
    expect(planCampaign).not.toHaveBeenCalled();
    expect(await Post.countDocuments()).toBe(0);
  });

  it("answers 503 and creates nothing when the AI is unavailable", async () => {
    vi.mocked(planCampaign).mockRejectedValue(new AIUnavailableError("Quota atteint"));
    const { auth } = await createUser();

    const res = await createCampaign(auth);

    expect(res.status).toBe(503);
    expect(res.body.message).toBe("Quota atteint");
    expect(await Campaign.countDocuments()).toBe(0);
    expect(await Post.countDocuments()).toBe(0);
  });
});

describe("campaign follow-up", () => {
  const setup = async () => {
    const owner = await createUser();
    const campaign = await Campaign.create({
      user: owner.user._id,
      title: "Soldes",
      topic: "Soldes d'été",
      platforms: ["linkedin"],
      startDate: inDays(-2),
      endDate: inDays(3),
    });
    const linked = (overrides: Record<string, unknown>) =>
      createPost(owner.user, { campaign: campaign._id, ...overrides });
    return { ...owner, campaign, linked };
  };

  it("lists campaigns with post counts by status", async () => {
    const { auth, linked } = await setup();
    await linked({ status: "draft", scheduledFor: inDays(1) });
    await linked({ status: "draft", scheduledFor: inDays(2) });
    await linked({ status: "published" });

    const res = await request(app).get("/api/campaigns").set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ title: "Soldes", counts: { draft: 2, published: 1 } });
  });

  it("shows a campaign with its posts by date, only to its owner", async () => {
    const { auth, campaign, linked } = await setup();
    await linked({ content: "deuxième", scheduledFor: inDays(2) });
    await linked({ content: "premier", scheduledFor: inDays(1) });
    const { auth: stranger } = await createUser();

    const mine = await request(app).get(`/api/campaigns/${campaign._id}`).set("Authorization", auth);
    const theirs = await request(app).get(`/api/campaigns/${campaign._id}`).set("Authorization", stranger);
    const malformed = await request(app).get("/api/campaigns/nope").set("Authorization", auth);

    expect(mine.body.posts.map((p: any) => p.content)).toEqual(["premier", "deuxième"]);
    expect(theirs.status).toBe(404);
    expect(malformed.status).toBe(404);
  });

  it("schedules the drafts still to come and reports the past ones", async () => {
    const { auth, campaign, linked } = await setup();
    const future = await linked({ status: "draft", scheduledFor: inDays(1) });
    const past = await linked({ status: "draft", scheduledFor: inDays(-1) });

    const res = await request(app)
      .post(`/api/campaigns/${campaign._id}/schedule`)
      .set("Authorization", auth);

    expect(res.body).toEqual({ scheduled: 1, skipped: 1, needImage: 0 });
    expect((await Post.findById(future._id))!.status).toBe("scheduled");
    expect((await Post.findById(past._id))!.status).toBe("draft");
  });

  it("keeps Instagram drafts without an image as drafts, and counts them", async () => {
    const { auth, campaign, linked } = await setup();
    const bare = await linked({ status: "draft", scheduledFor: inDays(1), platforms: ["instagram", "facebook"] });
    const pictured = await linked({
      status: "draft",
      scheduledFor: inDays(2),
      platforms: ["instagram"],
      mediaUrl: "https://res.cloudinary.com/x/image/upload/v1/a.jpg",
      mediaType: "image",
    });

    const res = await request(app)
      .post(`/api/campaigns/${campaign._id}/schedule`)
      .set("Authorization", auth);

    expect(res.body).toEqual({ scheduled: 1, skipped: 0, needImage: 1 });
    expect((await Post.findById(bare._id))!.status).toBe("draft");
    expect((await Post.findById(pictured._id))!.status).toBe("scheduled");
  });

  it("deletes the campaign and its unpublished posts, keeping published ones", async () => {
    const { auth, campaign, linked } = await setup();
    await linked({ status: "draft" });
    await linked({ status: "scheduled" });
    const published = await linked({ status: "published" });

    const res = await request(app).delete(`/api/campaigns/${campaign._id}`).set("Authorization", auth);

    expect(res.status).toBe(204);
    expect(await Campaign.exists({ _id: campaign._id })).toBeNull();
    const left = await Post.find();
    expect(left.map((p) => String(p._id))).toEqual([String(published._id)]);
    expect(left[0].campaign).toBeUndefined();
  });
});
