import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { Types } from "mongoose";
import app from "../../app.js";
import { Generation } from "../../models/Generation.js";
import { Post } from "../../models/Post.js";
import { createPost, createUser } from "../helpers.js";

const IMAGE = "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/a.jpg";
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

const split = (auth: string, id: unknown, schedule: unknown) =>
  request(app).post(`/api/posts/${id}/split`).set("Authorization", auth).send({ schedule });

describe("POST /api/posts/:id/split", () => {
  afterEach(() => vi.restoreAllMocks());

  it("puts the post back when the other posts can't be written, unless the scheduler took it", async () => {
    const { user, auth } = await createUser();
    const schedule = [
      { platform: "linkedin", scheduledFor: inHours(1) },
      { platform: "facebook", scheduledFor: inHours(2) },
    ];
    const kept = await createPost(user, { platforms: ["linkedin", "facebook"], scheduledFor: inHours(3) });
    const taken = await createPost(user, { platforms: ["linkedin", "facebook"], scheduledFor: inHours(3) });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const spy = vi.spyOn(Post, "insertMany").mockRejectedValueOnce(new Error("panne"));

    expect((await split(auth, kept._id, schedule)).status).toBe(500);
    expect((await Post.findById(kept._id))!.platforms).toEqual(["linkedin", "facebook"]);

    spy.mockImplementationOnce((async () => {
      // The scheduler claims the post meanwhile
      await Post.updateOne({ _id: taken._id }, { $set: { status: "publishing" } });
      throw new Error("panne");
    }) as any);
    expect((await split(auth, taken._id, schedule)).status).toBe(500);
    const after = (await Post.findById(taken._id))!;
    expect(after.status).toBe("publishing");
    expect(await Post.countDocuments({ user: user._id })).toBe(2);
  });

  it("gives each network its own post, date and version", async () => {
    const { user, auth } = await createUser();
    const campaign = new Types.ObjectId();
    const post = await createPost(user, {
      platforms: ["linkedin", "facebook", "twitter"],
      variants: { linkedin: "L", facebook: "F" },
      mediaUrl: IMAGE,
      mediaType: "image",
      scheduledFor: inHours(1),
      status: "failed",
      campaign,
      campaignPhase: "value",
    });
    const generation = await Generation.create({ user: user._id, prompt: "p", content: "c", posts: [post._id] });
    const dates = [inHours(1), inHours(5), inHours(30)];

    const res = await split(auth, post._id, [
      { platform: "linkedin", scheduledFor: dates[0] },
      { platform: "facebook", scheduledFor: dates[1] },
      { platform: "twitter", scheduledFor: dates[2] },
    ]);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(3);
    expect(res.body[0]._id).toBe(post._id.toString());
    expect(res.body.map((p: any) => p.platforms)).toEqual([["linkedin"], ["facebook"], ["twitter"]]);
    expect(res.body.map((p: any) => p.scheduledFor)).toEqual(dates);
    expect(res.body.map((p: any) => p.variants)).toEqual([{ linkedin: "L" }, { facebook: "F" }, {}]);
    for (const p of res.body) {
      expect(p).toMatchObject({
        content: "Hello (world)",
        mediaUrl: IMAGE,
        status: "scheduled",
        campaign: campaign.toString(),
        campaignPhase: "value",
      });
    }
    const linked = (await Generation.findById(generation._id))!.posts.map(String).sort();
    expect(linked).toEqual(res.body.map((p: any) => p._id).sort());
  });

  it("leaves a post being published or published alone", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, { platforms: ["linkedin", "facebook"], status: "published" });

    const res = await split(auth, post._id, [
      { platform: "linkedin", scheduledFor: inHours(1) },
      { platform: "facebook", scheduledFor: inHours(2) },
    ]);

    expect(res.status).toBe(409);
    expect(await Post.countDocuments({ user: user._id })).toBe(1);
  });

  it("needs exactly the post's networks", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, { platforms: ["linkedin", "facebook"], scheduledFor: inHours(1) });

    const other = await split(auth, post._id, [
      { platform: "linkedin", scheduledFor: inHours(1) },
      { platform: "twitter", scheduledFor: inHours(2) },
    ]);
    const missing = await split(auth, post._id, [{ platform: "linkedin", scheduledFor: inHours(1) }]);

    expect(other.status).toBe(400);
    expect(missing.status).toBe(400);
    expect(await Post.countDocuments({ user: user._id })).toBe(1);
  });

  it("refuses a post with a single network", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, { scheduledFor: inHours(1) });
    expect((await split(auth, post._id, [{ platform: "linkedin", scheduledFor: inHours(1) }])).status).toBe(400);
  });

  it("refuses Instagram without an image, unless the post is a draft", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, { platforms: ["linkedin", "instagram"], status: "draft", scheduledFor: inHours(1) });
    await Post.updateOne({ _id: post._id }, { $set: { status: "scheduled" } });
    const schedule = [
      { platform: "linkedin", scheduledFor: inHours(1) },
      { platform: "instagram", scheduledFor: inHours(2) },
    ];

    expect((await split(auth, post._id, schedule)).status).toBe(400);
    await Post.updateOne({ _id: post._id }, { $set: { status: "draft" } });
    expect((await split(auth, post._id, schedule)).status).toBe(200);
  });

  it("does not touch someone else's post", async () => {
    const { user: other } = await createUser();
    const { auth } = await createUser();
    const post = await createPost(other, { platforms: ["linkedin", "facebook"] });
    const res = await split(auth, post._id, [
      { platform: "linkedin", scheduledFor: inHours(1) },
      { platform: "facebook", scheduledFor: inHours(2) },
    ]);
    expect(res.status).toBe(404);
    expect((await split(auth, "pas-un-id", [])).status).toBe(404);
  });
});
