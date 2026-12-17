import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { Post } from "../../models/Post.js";
import { createPost, createUser } from "../helpers.js";

const inOneHour = () => new Date(Date.now() + 3_600_000).toISOString();

describe("POST /api/posts", () => {
  it("schedules a post, accepting platforms as a JSON string from a form", async () => {
    const { user, auth } = await createUser();

    const res = await request(app)
      .post("/api/posts")
      .set("Authorization", auth)
      .field("content", "Lancement de la boutique")
      .field("platforms", JSON.stringify(["linkedin", "facebook"]))
      .field("scheduledFor", inOneHour())
      .field("status", "scheduled");

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      content: "Lancement de la boutique",
      platforms: ["linkedin", "facebook"],
      status: "scheduled",
    });
    expect(await Post.countDocuments({ user: user._id })).toBe(1);
  });

  it("accepts platforms as a comma-separated string", async () => {
    const { auth } = await createUser();

    const res = await request(app)
      .post("/api/posts")
      .set("Authorization", auth)
      .field("content", "x")
      .field("platforms", "linkedin,instagram")
      .field("scheduledFor", inOneHour());

    expect(res.status).toBe(201);
    expect(res.body.platforms).toEqual(["linkedin", "instagram"]);
  });

  it("answers 400 for an unknown platform", async () => {
    const { auth } = await createUser();

    const res = await request(app)
      .post("/api/posts")
      .set("Authorization", auth)
      .field("content", "x")
      .field("platforms", JSON.stringify(["myspace"]))
      .field("scheduledFor", inOneHour());

    expect(res.status).toBe(400);
  });

  it("answers 400 without any platform", async () => {
    const { auth } = await createUser();

    const res = await request(app)
      .post("/api/posts")
      .set("Authorization", auth)
      .field("content", "x")
      .field("platforms", "[]")
      .field("scheduledFor", inOneHour());

    expect(res.status).toBe(400);
  });
});

describe("POST /api/posts, with an image already chosen", () => {
  const OURS = "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/photo.jpg";
  const send = (auth: string, mediaUrl: string, mediaType = "image") =>
    request(app)
      .post("/api/posts")
      .set("Authorization", auth)
      .send({ content: "x", platforms: ["linkedin"], scheduledFor: inOneHour(), mediaUrl, mediaType });

  beforeEach(() => {
    process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
  });
  afterEach(() => {
    delete process.env.CLOUDINARY_CLOUD_NAME;
  });

  it("keeps one of our own images, with the type its address says", async () => {
    const { auth } = await createUser();

    const res = await send(auth, OURS, "video");

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ mediaUrl: OURS, mediaType: "image" });
  });

  it("refuses an image from anywhere else, and creates nothing", async () => {
    const { user, auth } = await createUser();

    for (const url of [
      "https://example.com/photo.jpg",
      "https://res.cloudinary.com/other-cloud/image/upload/v1/social-scheduler/photo.jpg",
      "https://res.cloudinary.com/test-cloud/image/upload/v1/someone-else/photo.jpg",
      "javascript:alert(1)",
    ]) {
      const res = await send(auth, url);
      expect(res.status, url).toBe(400);
      expect(res.body.message).toBe("Image invalide");
    }
    expect(await Post.countDocuments({ user: user._id })).toBe(0);
  });

  it("treats an empty image field from a form as no image", async () => {
    const { auth } = await createUser();

    const res = await request(app)
      .post("/api/posts")
      .set("Authorization", auth)
      .field("content", "x")
      .field("platforms", "linkedin")
      .field("scheduledFor", inOneHour())
      .field("mediaUrl", "");

    expect(res.status).toBe(201);
    expect(res.body.mediaUrl).toBeUndefined();
  });
});

describe("GET /api/posts", () => {
  it("lists only the user's own posts", async () => {
    const { user, auth } = await createUser();
    const { user: other } = await createUser();
    await createPost(user, { content: "mine" });
    await createPost(other, { content: "theirs" });

    const res = await request(app).get("/api/posts").set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body.map((p: any) => p.content)).toEqual(["mine"]);
  });
});
