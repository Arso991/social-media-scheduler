import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { cloudinary } from "../../config/cloudinary.js";
import { Post } from "../../models/Post.js";
import { Generation } from "../../models/Generation.js";
import { createPost, createUser } from "../helpers.js";

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);

describe("POST /api/posts status", () => {
  it("refuses to create a post the client claims is already published", async () => {
    const { auth } = await createUser();
    const res = await request(app)
      .post("/api/posts")
      .set("Authorization", auth)
      .send({ content: "x", platforms: ["linkedin"], scheduledFor: inDays(1), status: "published" });
    expect(res.status).toBe(400);
    expect(await Post.countDocuments()).toBe(0);
  });

  it("accepts a draft", async () => {
    const { auth } = await createUser();
    const res = await request(app)
      .post("/api/posts")
      .set("Authorization", auth)
      .send({ content: "x", platforms: ["linkedin"], scheduledFor: inDays(1), status: "draft" });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe("draft");
  });
});

describe("GET /api/posts?from&to", () => {
  it("returns only the user's posts in the window, by date", async () => {
    const { user, auth } = await createUser();
    const { user: other } = await createUser();
    await createPost(user, { content: "later", scheduledFor: inDays(3) });
    await createPost(user, { content: "sooner", scheduledFor: inDays(2) });
    await createPost(user, { content: "outside", scheduledFor: inDays(40) });
    await createPost(other, { scheduledFor: inDays(2) });

    const res = await request(app)
      .get("/api/posts")
      .query({ from: inDays(1).toISOString(), to: inDays(10).toISOString() })
      .set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body.map((p: any) => p.content)).toEqual(["sooner", "later"]);
  });

  it("answers 400 for an invalid date", async () => {
    const { auth } = await createUser();
    const res = await request(app).get("/api/posts?from=demain").set("Authorization", auth);
    expect(res.status).toBe(400);
  });
});

describe("PATCH /api/posts/:id", () => {
  it("moves a scheduled post and edits its content", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, { scheduledFor: inDays(1) });
    const target = inDays(5);

    const res = await request(app)
      .patch(`/api/posts/${post._id}`)
      .set("Authorization", auth)
      .send({ scheduledFor: target.toISOString(), content: "Nouveau texte" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ content: "Nouveau texte", status: "scheduled" });
    expect(new Date(res.body.scheduledFor).getTime()).toBe(target.getTime());
  });

  it("turns a draft into a scheduled post", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, { status: "draft", scheduledFor: inDays(1) });

    const res = await request(app)
      .patch(`/api/posts/${post._id}`)
      .set("Authorization", auth)
      .send({ status: "scheduled" });

    expect(res.body.status).toBe("scheduled");
  });

  it("puts an edited failed post back in the queue and clears the error", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, { status: "failed", error: "LinkedIn down" });

    const res = await request(app)
      .patch(`/api/posts/${post._id}`)
      .set("Authorization", auth)
      .send({ scheduledFor: inDays(1).toISOString() });

    expect(res.body.status).toBe("scheduled");
    expect(res.body.error).toBeUndefined();
  });

  it.each(["publishing", "published"])("refuses to edit a %s post", async (status) => {
    const { user, auth } = await createUser();
    const post = await createPost(user, { status });

    const res = await request(app)
      .patch(`/api/posts/${post._id}`)
      .set("Authorization", auth)
      .send({ content: "trop tard" });

    expect(res.status).toBe(409);
    expect((await Post.findById(post._id))!.content).not.toBe("trop tard");
  });

  it("refuses a status only the scheduler may set, and invalid platforms", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user);

    const status = await request(app)
      .patch(`/api/posts/${post._id}`)
      .set("Authorization", auth)
      .send({ status: "published" });
    const platforms = await request(app)
      .patch(`/api/posts/${post._id}`)
      .set("Authorization", auth)
      .send({ platforms: [] });

    expect(status.status).toBe(400);
    expect(platforms.status).toBe(400);
  });

  it("answers 404 for another user's post or a malformed id", async () => {
    const { auth } = await createUser();
    const { user: other } = await createUser();
    const post = await createPost(other);

    const foreign = await request(app)
      .patch(`/api/posts/${post._id}`)
      .set("Authorization", auth)
      .send({ content: "piraté" });
    const malformed = await request(app)
      .patch("/api/posts/pas-un-id")
      .set("Authorization", auth)
      .send({ content: "x" });

    expect(foreign.status).toBe(404);
    expect(malformed.status).toBe(404);
    expect((await Post.findById(post._id))!.content).not.toBe("piraté");
  });
});

describe("DELETE /api/posts/:id", () => {
  const mediaUrl = "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/a.jpg";

  beforeEach(() => {
    process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
    vi.spyOn(cloudinary.uploader, "destroy").mockResolvedValue({} as any);
  });

  it("deletes the post and its media", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, { mediaUrl, mediaType: "image" });

    const res = await request(app).delete(`/api/posts/${post._id}`).set("Authorization", auth);

    expect(res.status).toBe(204);
    expect(await Post.exists({ _id: post._id })).toBeNull();
    expect(cloudinary.uploader.destroy).toHaveBeenCalledWith("social-scheduler/a", {
      resource_type: "image",
    });
  });

  it("keeps a media an AI generation still uses", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, { mediaUrl });
    await Generation.create({ user: user._id, prompt: "p", content: "c", mediaUrl });

    await request(app).delete(`/api/posts/${post._id}`).set("Authorization", auth);

    expect(cloudinary.uploader.destroy).not.toHaveBeenCalled();
  });

  it("refuses while publishing, and hides other users' posts", async () => {
    const { user, auth } = await createUser();
    const { user: other } = await createUser();
    const publishing = await createPost(user, { status: "publishing" });
    const foreign = await createPost(other);

    const busy = await request(app).delete(`/api/posts/${publishing._id}`).set("Authorization", auth);
    const notMine = await request(app).delete(`/api/posts/${foreign._id}`).set("Authorization", auth);

    expect(busy.status).toBe(409);
    expect(notMine.status).toBe(404);
    expect(await Post.countDocuments()).toBe(2);
  });
});

describe("PATCH /api/posts/:id media", () => {
  const ours = "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/b.jpg";

  beforeEach(() => {
    process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
  });

  it("sets one of our images, removes it with null, refuses a foreign URL", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, { scheduledFor: inDays(1) });

    const set = await request(app)
      .patch(`/api/posts/${post._id}`)
      .set("Authorization", auth)
      .send({ mediaUrl: ours });
    expect(set.body).toMatchObject({ mediaUrl: ours, mediaType: "image" });

    const foreign = await request(app)
      .patch(`/api/posts/${post._id}`)
      .set("Authorization", auth)
      .send({ mediaUrl: "https://example.com/x.jpg" });
    expect(foreign.status).toBe(400);

    const removed = await request(app)
      .patch(`/api/posts/${post._id}`)
      .set("Authorization", auth)
      .send({ mediaUrl: null });
    expect(removed.body.mediaUrl).toBeUndefined();
    expect(removed.body.mediaType).toBeUndefined();
  });

  it("frees the image it replaces, unless an AI generation still uses it", async () => {
    vi.spyOn(cloudinary.uploader, "destroy").mockResolvedValue({} as any);
    const { user, auth } = await createUser();
    const old = "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/old.jpg";
    const kept = "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/kept.jpg";
    const post = await createPost(user, { scheduledFor: inDays(1), mediaUrl: old, mediaType: "image" });

    await request(app).patch(`/api/posts/${post._id}`).set("Authorization", auth).send({ mediaUrl: kept });
    expect(cloudinary.uploader.destroy).toHaveBeenCalledWith("social-scheduler/old", { resource_type: "image" });

    vi.mocked(cloudinary.uploader.destroy).mockClear();
    await Generation.create({ user: user._id, prompt: "p", content: "c", mediaUrl: kept });
    await request(app).patch(`/api/posts/${post._id}`).set("Authorization", auth).send({ mediaUrl: null });
    expect(cloudinary.uploader.destroy).not.toHaveBeenCalled();
  });
});

describe("Instagram needs an image", () => {
  const IMAGE = "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/a.jpg";
  beforeEach(() => {
    process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
  });
  const later = () => new Date(Date.now() + 3_600_000).toISOString();

  it("refuses to schedule an Instagram post without an image, but keeps it as a draft", async () => {
    const { auth } = await createUser();
    const base = { content: "x", platforms: ["instagram"], scheduledFor: later() };

    const scheduled = await request(app).post("/api/posts").set("Authorization", auth).send(base);
    expect(scheduled.status).toBe(400);
    expect(scheduled.body.message).toMatch(/^Instagram exige une image/);

    const draft = await request(app).post("/api/posts").set("Authorization", auth).send({ ...base, status: "draft" });
    expect(draft.status).toBe(201);

    const pictured = await request(app)
      .post("/api/posts")
      .set("Authorization", auth)
      .send({ ...base, mediaUrl: IMAGE });
    expect(pictured.status).toBe(201);
  });

  it("refuses an edit that would leave a scheduled Instagram post without its image", async () => {
    const { user, auth } = await createUser();
    const post = await createPost(user, {
      platforms: ["facebook"],
      scheduledFor: new Date(Date.now() + 3_600_000),
    });

    const addInstagram = await request(app)
      .patch(`/api/posts/${post._id}`)
      .set("Authorization", auth)
      .send({ platforms: ["facebook", "instagram"] });
    expect(addInstagram.status).toBe(400);

    const asDraft = await request(app)
      .patch(`/api/posts/${post._id}`)
      .set("Authorization", auth)
      .send({ platforms: ["facebook", "instagram"], status: "draft" });
    expect(asDraft.status).toBe(200);

    const withImage = await request(app)
      .patch(`/api/posts/${post._id}`)
      .set("Authorization", auth)
      .send({ status: "scheduled", mediaUrl: IMAGE });
    expect(withImage.status).toBe(200);

    const removeImage = await request(app)
      .patch(`/api/posts/${post._id}`)
      .set("Authorization", auth)
      .send({ mediaUrl: null });
    expect(removeImage.status).toBe(400);
  });
});

