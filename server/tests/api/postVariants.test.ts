import { describe, expect, it } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { Generation } from "../../models/Generation.js";
import { Post } from "../../models/Post.js";
import { createPost, createUser } from "../helpers.js";

const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString();

const generation = (user: any, overrides: Record<string, unknown> = {}) =>
  Generation.create({
    user: user._id,
    prompt: "Café",
    content: "L",
    platforms: ["linkedin", "twitter"],
    variants: { linkedin: "L", twitter: "T" },
    ...overrides,
  });

describe("versions per network on posts", () => {
  it("keeps the versions of the post's networks only", async () => {
    const { auth } = await createUser();
    const res = await request(app).post("/api/posts").set("Authorization", auth).send({
      content: "C",
      platforms: ["linkedin", "twitter"],
      variants: { linkedin: "L", facebook: "F" },
      status: "draft",
      scheduledFor: tomorrow(),
    });

    expect(res.status).toBe(201);
    expect(res.body.variants).toEqual({ linkedin: "L" });
  });

  it("reads versions sent as a JSON string, as a FormData does", async () => {
    const { auth } = await createUser();
    const res = await request(app).post("/api/posts").set("Authorization", auth)
      .field("content", "C")
      .field("platforms", "linkedin,twitter")
      .field("variants", JSON.stringify({ twitter: "T" }))
      .field("status", "draft")
      .field("scheduledFor", tomorrow());

    expect(res.status).toBe(201);
    expect(res.body.variants).toEqual({ twitter: "T" });
  });

  it("refuses unreadable versions", async () => {
    const { auth } = await createUser();
    const res = await request(app).post("/api/posts").set("Authorization", auth).send({
      content: "C",
      platforms: ["linkedin"],
      variants: "{bad",
      status: "draft",
      scheduledFor: tomorrow(),
    });

    expect(res.status).toBe(400);
    expect(await Post.countDocuments()).toBe(0);
  });

  it("drops the version of a network taken off the post", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, {
      platforms: ["linkedin", "twitter"],
      variants: { linkedin: "L", twitter: "T" },
      scheduledFor: tomorrow(),
    });

    const res = await request(app).patch(`/api/posts/${post._id}`).set("Authorization", auth)
      .send({ platforms: ["twitter"] });

    expect(res.status).toBe(200);
    expect(res.body.variants).toEqual({ twitter: "T" });
  });

  it("saves edited versions", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, {
      platforms: ["linkedin", "facebook"],
      variants: { linkedin: "L", facebook: "F" },
      scheduledFor: tomorrow(),
    });

    const res = await request(app).patch(`/api/posts/${post._id}`).set("Authorization", auth)
      .send({ variants: { linkedin: "L", facebook: "Retouché" } });

    expect(res.status).toBe(200);
    expect(res.body.variants).toEqual({ linkedin: "L", facebook: "Retouché" });
  });
});

describe("PATCH /api/posts/generations/:id", () => {
  it("saves the edited text of a generation not scheduled yet", async () => {
    const { user, auth } = await createUser();
    const gen = await generation(user);

    const res = await request(app).patch(`/api/posts/generations/${gen._id}`).set("Authorization", auth)
      .send({ content: "L2", variants: { linkedin: "L2", twitter: "Retouché" } });

    expect(res.status).toBe(200);
    expect(res.body.variants).toEqual({ linkedin: "L2", twitter: "Retouché" });
    const saved = await Generation.findById(gen._id).lean();
    expect(saved?.content).toBe("L2");
    expect(saved?.variants).toEqual({ linkedin: "L2", twitter: "Retouché" });
  });

  it("refuses an empty main text", async () => {
    const { user, auth } = await createUser();
    const gen = await generation(user);

    const res = await request(app).patch(`/api/posts/generations/${gen._id}`).set("Authorization", auth)
      .send({ content: "  " });

    expect(res.status).toBe(400);
  });

  it("refuses once the generation is scheduled: the post is edited instead", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, { scheduledFor: tomorrow() });
    const gen = await generation(user, { post: post._id });

    const res = await request(app).patch(`/api/posts/generations/${gen._id}`).set("Authorization", auth)
      .send({ content: "x" });

    expect(res.status).toBe(409);
  });

  it("does not touch someone else's generation", async () => {
    const { user } = await createUser();
    const { auth: otherAuth } = await createUser();
    const gen = await generation(user);

    const res = await request(app).patch(`/api/posts/generations/${gen._id}`).set("Authorization", otherAuth)
      .send({ content: "x" });

    expect(res.status).toBe(404);
    expect((await request(app).patch("/api/posts/generations/nope").set("Authorization", otherAuth).send({})).status).toBe(404);
  });

  it("lists generations with the versions of their post", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, {
      platforms: ["linkedin"],
      variants: { linkedin: "Publié" },
      scheduledFor: tomorrow(),
    });
    await generation(user, { post: post._id });

    const res = await request(app).get("/api/posts/generations").set("Authorization", auth);

    expect(res.body[0].post.variants).toEqual({ linkedin: "Publié" });
  });
});
