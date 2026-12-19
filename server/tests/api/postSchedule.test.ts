import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { cloudinary } from "../../config/cloudinary.js";
import { Generation } from "../../models/Generation.js";
import { Post } from "../../models/Post.js";
import { INSTAGRAM_NEEDS_IMAGE } from "../../controllers/postController.js";
import { createUser } from "../helpers.js";

const COMMON = "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/common.jpg";
const OWN = "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/facebook.jpg";
const UPLOADED = "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/up.jpg";
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

beforeEach(() => {
  process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
});
afterEach(() => {
  delete process.env.CLOUDINARY_CLOUD_NAME;
  vi.restoreAllMocks();
});

const post = (auth: string, body: Record<string, unknown>) =>
  request(app).post("/api/posts").set("Authorization", auth).send({ content: "Texte", status: "scheduled", ...body });

describe("POST /api/posts with one date per network", () => {
  it("creates one post per network with its version, date and image", async () => {
    const { user, auth } = await createUser();
    const linkedinAt = inHours(1);
    const facebookAt = inHours(26);

    const res = await post(auth, {
      platforms: ["linkedin", "facebook"],
      variants: { linkedin: "Version LinkedIn", facebook: "Version Facebook" },
      mediaUrl: COMMON,
      schedule: [
        { platform: "linkedin", scheduledFor: linkedinAt },
        { platform: "facebook", scheduledFor: facebookAt, mediaUrl: OWN },
      ],
    });

    expect(res.status).toBe(201);
    expect(res.body).toHaveLength(2);
    const [linkedin, facebook] = res.body;
    expect(linkedin).toMatchObject({
      platforms: ["linkedin"],
      variants: { linkedin: "Version LinkedIn" },
      scheduledFor: linkedinAt,
      mediaUrl: COMMON,
      status: "scheduled",
    });
    expect(facebook).toMatchObject({
      platforms: ["facebook"],
      variants: { facebook: "Version Facebook" },
      scheduledFor: facebookAt,
      mediaUrl: OWN,
    });
    expect(await Post.countDocuments({ user: user._id })).toBe(2);
  });

  it("uploads the file once for every post", async () => {
    const { auth } = await createUser();
    const upload = vi.spyOn(cloudinary.uploader, "upload_stream").mockImplementation(((_o: any, cb: any) => ({
      end: () => cb(undefined, { secure_url: UPLOADED, resource_type: "image" }),
    })) as any);

    const res = await request(app)
      .post("/api/posts")
      .set("Authorization", auth)
      .field("content", "Texte")
      .field("status", "scheduled")
      .field("platforms", JSON.stringify(["linkedin", "facebook"]))
      .field(
        "schedule",
        JSON.stringify([
          { platform: "linkedin", scheduledFor: inHours(1) },
          { platform: "facebook", scheduledFor: inHours(2) },
        ]),
      )
      .attach("media", Buffer.from("png"), { filename: "a.png", contentType: "image/png" });

    expect(res.status).toBe(201);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(res.body.map((p: any) => p.mediaUrl)).toEqual([UPLOADED, UPLOADED]);
  });

  it("frees the uploaded file when the request is refused after the upload", async () => {
    const { auth } = await createUser();
    vi.spyOn(cloudinary.uploader, "upload_stream").mockImplementation(((_o: any, cb: any) => ({
      end: () => cb(undefined, { secure_url: UPLOADED, resource_type: "image" }),
    })) as any);
    const destroy = vi.spyOn(cloudinary.uploader, "destroy").mockResolvedValue({} as any);

    const res = await request(app)
      .post("/api/posts")
      .set("Authorization", auth)
      .field("content", "")
      .field("status", "scheduled")
      .field("schedule", JSON.stringify([{ platform: "linkedin", scheduledFor: inHours(1) }]))
      .attach("media", Buffer.from("png"), { filename: "a.png", contentType: "image/png" });

    expect(res.status).toBe(400);
    expect(destroy).toHaveBeenCalledWith("social-scheduler/up", { resource_type: "image" });
  });

  it("refuses the whole request when Instagram has no image, unless it is a draft", async () => {
    const { user, auth } = await createUser();
    const schedule = [
      { platform: "linkedin", scheduledFor: inHours(1) },
      { platform: "instagram", scheduledFor: inHours(2) },
    ];

    const refused = await post(auth, { platforms: ["linkedin", "instagram"], schedule });
    expect(refused.status).toBe(400);
    expect(refused.body.message).toBe(INSTAGRAM_NEEDS_IMAGE);
    expect(await Post.countDocuments({ user: user._id })).toBe(0);

    const draft = await post(auth, { platforms: ["linkedin", "instagram"], schedule, status: "draft" });
    expect(draft.status).toBe(201);
  });

  it("accepts Instagram when only its own entry has an image", async () => {
    const { auth } = await createUser();
    const res = await post(auth, {
      platforms: ["linkedin", "instagram"],
      schedule: [
        { platform: "linkedin", scheduledFor: inHours(1) },
        { platform: "instagram", scheduledFor: inHours(2), mediaUrl: OWN },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body[0].mediaUrl).toBeUndefined();
  });

  it("links a generation to every post, once", async () => {
    const { user, auth } = await createUser();
    const generation = await Generation.create({ user: user._id, prompt: "p", content: "c" });
    const body = {
      platforms: ["linkedin", "facebook"],
      generationId: generation._id.toString(),
      schedule: [
        { platform: "linkedin", scheduledFor: inHours(1) },
        { platform: "facebook", scheduledFor: inHours(2) },
      ],
    };

    const results = await Promise.all([post(auth, body), post(auth, body)]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const created = results.find((r) => r.status === 201)!.body.map((p: any) => p._id);
    expect(await Post.countDocuments({ user: user._id })).toBe(2);
    expect((await Generation.findById(generation._id))!.posts.map(String).sort()).toEqual([...created].sort());
  });

  it("never links two sets of posts when a second request comes during the first one's writing", async () => {
    const { user, auth } = await createUser();
    const generation = await Generation.create({ user: user._id, prompt: "p", content: "c" });
    const body = {
      platforms: ["linkedin", "facebook"],
      generationId: generation._id.toString(),
      schedule: [
        { platform: "linkedin", scheduledFor: inHours(1) },
        { platform: "facebook", scheduledFor: inHours(2) },
      ],
    };
    const insertMany = Post.insertMany.bind(Post);
    let second: Promise<request.Response> | null = null;
    vi.spyOn(Post, "insertMany").mockImplementation(((docs: any, opts?: any) => {
      // The first request is writing: the second one arrives right then
      if (!second) {
        second = post(auth, body).then((r) => r);
        return second.then(() => insertMany(docs, opts));
      }
      return insertMany(docs, opts);
    }) as any);

    const first = await post(auth, body);
    const other = await second!;

    expect([first.status, other.status].sort()).toEqual([201, 409]);
    expect(await Post.countDocuments({ user: user._id })).toBe(2);
    const linked = (await Generation.findById(generation._id))!.posts.map(String).sort();
    const kept = (await Post.find({ user: user._id })).map((p) => String(p._id)).sort();
    expect(linked).toEqual(kept);
  });

  it("creates nothing when an entry is invalid", async () => {
    const { user, auth } = await createUser();
    const generation = await Generation.create({ user: user._id, prompt: "p", content: "c" });

    const res = await post(auth, {
      platforms: ["linkedin"],
      generationId: generation._id.toString(),
      schedule: [
        { platform: "linkedin", scheduledFor: inHours(1) },
        { platform: "linkedin", scheduledFor: inHours(2) },
      ],
    });

    expect(res.status).toBe(400);
    expect(await Post.countDocuments({ user: user._id })).toBe(0);
    expect((await Generation.findById(generation._id))!.posts).toEqual([]);
  });

  it("keeps the single post when there is no schedule", async () => {
    const { auth } = await createUser();
    const res = await post(auth, { platforms: ["linkedin", "facebook"], scheduledFor: inHours(1) });
    expect(res.status).toBe(201);
    expect(res.body.platforms).toEqual(["linkedin", "facebook"]);
  });
});
