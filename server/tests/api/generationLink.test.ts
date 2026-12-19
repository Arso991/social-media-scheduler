import { describe, expect, it } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { Generation } from "../../models/Generation.js";
import { Post } from "../../models/Post.js";
import { createPost, createUser } from "../helpers.js";

const inOneHour = () => new Date(Date.now() + 3_600_000).toISOString();

const createGeneration = (user: any, overrides: Record<string, unknown> = {}) =>
  Generation.create({ user: user._id, prompt: "Café", content: "Le café est prêt", ...overrides });

const schedule = (auth: string, generationId: unknown) =>
  request(app)
    .post("/api/posts")
    .set("Authorization", auth)
    .send({
      content: "Le café est prêt, version relue",
      platforms: ["linkedin"],
      scheduledFor: inOneHour(),
      status: "scheduled",
      generationId,
    });

describe("Scheduling a generation", () => {
  it("links the generation to its post, which the list then shows", async () => {
    const { user, auth } = await createUser();
    const generation = await createGeneration(user);

    const res = await schedule(auth, generation._id.toString());

    expect(res.status).toBe(201);
    expect((await Generation.findById(generation._id))!.posts.map(String)).toEqual([res.body._id]);

    const list = await request(app).get("/api/posts/generations").set("Authorization", auth);
    expect(list.body[0].content).toBe("Le café est prêt");
    expect(list.body[0].posts).toHaveLength(1);
    expect(list.body[0].posts[0]).toMatchObject({
      _id: res.body._id,
      content: "Le café est prêt, version relue",
      status: "scheduled",
    });
  });

  it("refuses to schedule the same generation twice", async () => {
    const { user, auth } = await createUser();
    const generation = await createGeneration(user);
    await schedule(auth, generation._id.toString());

    const res = await schedule(auth, generation._id.toString());

    expect(res.status).toBe(409);
    expect(await Post.countDocuments({ user: user._id })).toBe(1);
  });

  it("lets it be scheduled again once its post is deleted", async () => {
    const { user, auth } = await createUser();
    const generation = await createGeneration(user);
    const first = await schedule(auth, generation._id.toString());

    await request(app).delete(`/api/posts/${first.body._id}`).set("Authorization", auth).expect(204);
    expect((await Generation.findById(generation._id))!.posts).toEqual([]);

    const res = await schedule(auth, generation._id.toString());
    expect(res.status).toBe(201);
  });

  it("does not block on a link to a post that no longer exists", async () => {
    const { user, auth } = await createUser();
    const gone = await createPost(user);
    const generation = await createGeneration(user, { posts: [gone._id] });
    await gone.deleteOne();

    const list = await request(app).get("/api/posts/generations").set("Authorization", auth);
    expect(list.body[0].posts).toEqual([]);
    expect((await schedule(auth, generation._id.toString())).status).toBe(201);
  });

  it("stays scheduled while one of its posts remains", async () => {
    const { user, auth } = await createUser();
    const a = await createPost(user, { platforms: ["linkedin"] });
    const b = await createPost(user, { platforms: ["facebook"] });
    const generation = await createGeneration(user, { posts: [a._id, b._id] });
    const id = generation._id.toString();

    await request(app).delete(`/api/posts/${a._id}`).set("Authorization", auth).expect(204);
    expect((await Generation.findById(id))!.posts.map(String)).toEqual([b._id.toString()]);
    expect((await request(app).patch(`/api/posts/generations/${id}`).set("Authorization", auth).send({ content: "x" })).status).toBe(409);
    expect((await request(app).delete(`/api/posts/generations/${id}`).set("Authorization", auth)).status).toBe(409);
    expect((await schedule(auth, id)).status).toBe(409);

    await request(app).delete(`/api/posts/${b._id}`).set("Authorization", auth).expect(204);
    expect((await Generation.findById(id))!.posts).toEqual([]);
    expect((await request(app).delete(`/api/posts/generations/${id}`).set("Authorization", auth)).status).toBe(204);
  });

  it("answers 404 for another user's generation or a malformed id, and creates nothing", async () => {
    const { user: other } = await createUser();
    const { user, auth } = await createUser();
    const theirs = await createGeneration(other);

    expect((await schedule(auth, theirs._id.toString())).status).toBe(404);
    expect((await schedule(auth, "pas-un-id")).status).toBe(404);
    expect(await Post.countDocuments({ user: user._id })).toBe(0);
  });
});
