import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { cloudinary } from "../../config/cloudinary.js";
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

  it("keeps the image chosen for a generation, and frees the one it replaces", async () => {
    process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
    vi.spyOn(cloudinary.uploader, "destroy").mockResolvedValue({} as any);
    const { user, auth } = await createUser();
    const old = "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/old.jpg";
    const chosen = "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/stock/new.jpg";
    const gen = await generation(user, { mediaUrl: old, mediaType: "image" });

    const res = await request(app).patch(`/api/posts/generations/${gen._id}`).set("Authorization", auth)
      .send({ mediaUrl: chosen });

    expect(res.status).toBe(200);
    const saved = await Generation.findById(gen._id).lean();
    expect(saved?.mediaUrl).toBe(chosen);
    expect(saved?.mediaType).toBe("image");
    expect(cloudinary.uploader.destroy).toHaveBeenCalledWith("social-scheduler/old", { resource_type: "image" });
  });

  it("removes the image of a generation, and refuses an image that is not ours", async () => {
    process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
    vi.spyOn(cloudinary.uploader, "destroy").mockResolvedValue({} as any);
    const { user, auth } = await createUser();
    const gen = await generation(user, {
      mediaUrl: "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/a.jpg",
      mediaType: "image",
    });

    const bad = await request(app).patch(`/api/posts/generations/${gen._id}`).set("Authorization", auth)
      .send({ mediaUrl: "https://example.com/x.jpg" });
    expect(bad.status).toBe(400);

    const res = await request(app).patch(`/api/posts/generations/${gen._id}`).set("Authorization", auth)
      .send({ mediaUrl: null });
    expect(res.status).toBe(200);
    const saved = await Generation.findById(gen._id).lean();
    expect(saved?.mediaUrl).toBeFalsy();
    expect(saved?.mediaType).toBeFalsy();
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
    const gen = await generation(user, { posts: [post._id] });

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
    await generation(user, { posts: [post._id] });

    const res = await request(app).get("/api/posts/generations").set("Authorization", auth);

    expect(res.body[0].posts[0].variants).toEqual({ linkedin: "Publié" });
  });
});

describe("DELETE /api/posts/generations/:id", () => {
  const mediaUrl = "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/g.jpg";

  beforeEach(() => {
    process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
    vi.spyOn(cloudinary.uploader, "destroy").mockResolvedValue({} as any);
  });

  it("deletes a generation never scheduled, with its image", async () => {
    const { user, auth } = await createUser();
    const gen = await generation(user, { mediaUrl, mediaType: "image" });

    const res = await request(app).delete(`/api/posts/generations/${gen._id}`).set("Authorization", auth);

    expect(res.status).toBe(204);
    expect(await Generation.exists({ _id: gen._id })).toBeNull();
    expect(cloudinary.uploader.destroy).toHaveBeenCalledWith("social-scheduler/g", {
      resource_type: "image",
    });
  });

  it("keeps an image a post still uses", async () => {
    const { user, auth } = await createUser();
    await createPost(user, { mediaUrl, scheduledFor: tomorrow() });
    const gen = await generation(user, { mediaUrl });

    await request(app).delete(`/api/posts/generations/${gen._id}`).set("Authorization", auth);

    expect(cloudinary.uploader.destroy).not.toHaveBeenCalled();
  });

  it("deletes a generation whose post was deleted", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, { scheduledFor: tomorrow() });
    const gen = await generation(user, { posts: [post._id] });
    await Post.deleteOne({ _id: post._id });

    const res = await request(app).delete(`/api/posts/generations/${gen._id}`).set("Authorization", auth);

    expect(res.status).toBe(204);
  });

  it("refuses once scheduled: the post is deleted instead", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, { scheduledFor: tomorrow() });
    const gen = await generation(user, { posts: [post._id] });

    const res = await request(app).delete(`/api/posts/generations/${gen._id}`).set("Authorization", auth);

    expect(res.status).toBe(409);
    expect(await Generation.exists({ _id: gen._id })).not.toBeNull();
  });

  it("does not touch someone else's generation", async () => {
    const { user } = await createUser();
    const { auth: otherAuth } = await createUser();
    const gen = await generation(user);

    const res = await request(app).delete(`/api/posts/generations/${gen._id}`).set("Authorization", otherAuth);

    expect(res.status).toBe(404);
    expect(await Generation.exists({ _id: gen._id })).not.toBeNull();
    expect((await request(app).delete("/api/posts/generations/nope").set("Authorization", otherAuth)).status).toBe(404);
  });
});

describe("GET /api/posts/generations, by pages", () => {
  it("sends the newest first, a page at a time, with the total", async () => {
    const { user, auth } = await createUser();
    for (let i = 0; i < 5; i++) await generation(user, { content: `G${i}` });
    await generation((await createUser()).user, { content: "Pas à moi" });

    const first = await request(app).get("/api/posts/generations?limit=2").set("Authorization", auth);
    expect(first.body.map((g: any) => g.content)).toEqual(["G4", "G3"]);
    expect(first.headers["x-total-count"]).toBe("5");

    const next = await request(app)
      .get(`/api/posts/generations?limit=2&before=${first.body[1]._id}`)
      .set("Authorization", auth);
    expect(next.body.map((g: any) => g.content)).toEqual(["G2", "G1"]);
  });

  it("sends 12 at most by default, 50 at most when asked, and ignores a bad cursor", async () => {
    const { user, auth } = await createUser();
    await Generation.insertMany(
      Array.from({ length: 60 }, (_, i) => ({ user: user._id, prompt: "p", content: `G${i}` })),
    );

    expect((await request(app).get("/api/posts/generations").set("Authorization", auth)).body).toHaveLength(12);
    expect((await request(app).get("/api/posts/generations?limit=500").set("Authorization", auth)).body).toHaveLength(50);
    expect((await request(app).get("/api/posts/generations?before=nope").set("Authorization", auth)).body).toHaveLength(12);
  });
});

describe("A generation's image for one network", () => {
  const A = "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/a.jpg";
  const B = "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/b.jpg";
  const patch = (auth: string, id: unknown, body: Record<string, unknown>) =>
    request(app).patch(`/api/posts/generations/${id}`).set("Authorization", auth).send(body);

  beforeEach(() => {
    process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
    vi.spyOn(cloudinary.uploader, "destroy").mockResolvedValue({} as any);
  });

  it("keeps it, and frees the one it replaces or removes", async () => {
    const { user, auth } = await createUser();
    const gen = await generation(user);

    const first = await patch(auth, gen._id, { mediaByPlatform: { facebook: A } });
    expect(first.status).toBe(200);
    expect(first.body.mediaByPlatform).toEqual({ facebook: A });

    await patch(auth, gen._id, { mediaByPlatform: { facebook: B, linkedin: A } });
    expect(cloudinary.uploader.destroy).not.toHaveBeenCalled();

    const removed = await patch(auth, gen._id, { mediaByPlatform: { facebook: null } });
    expect(removed.body.mediaByPlatform).toEqual({ linkedin: A });
    expect(cloudinary.uploader.destroy).toHaveBeenCalledWith("social-scheduler/b", { resource_type: "image" });
  });

  it("does not free an image a post still uses", async () => {
    const { user, auth } = await createUser();
    await createPost(user, { mediaUrl: A, scheduledFor: tomorrow() });
    const gen = await generation(user, { mediaByPlatform: { facebook: A } });

    await patch(auth, gen._id, { mediaByPlatform: { facebook: null } });

    expect(cloudinary.uploader.destroy).not.toHaveBeenCalled();
  });

  it("frees them when the generation is deleted", async () => {
    const { user, auth } = await createUser();
    const gen = await generation(user, { mediaByPlatform: { facebook: A } });

    await request(app).delete(`/api/posts/generations/${gen._id}`).set("Authorization", auth).expect(204);

    expect(cloudinary.uploader.destroy).toHaveBeenCalledWith("social-scheduler/a", { resource_type: "image" });
  });

  it("refuses an image from elsewhere or an unknown network", async () => {
    const { user, auth } = await createUser();
    const gen = await generation(user);

    expect((await patch(auth, gen._id, { mediaByPlatform: { facebook: "https://example.com/a.jpg" } })).status).toBe(400);
    expect((await patch(auth, gen._id, { mediaByPlatform: { myspace: A } })).status).toBe(400);
    expect((await patch(auth, gen._id, { mediaByPlatform: "x" })).status).toBe(400);
  });
});
