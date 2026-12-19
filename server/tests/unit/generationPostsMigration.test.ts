import { describe, expect, it } from "vitest";
import { Types } from "mongoose";
import { Generation } from "../../models/Generation.js";
import { migrateGenerationPosts } from "../../migrations/generationPosts.js";

describe("migrateGenerationPosts", () => {
  it("turns the single post link into a list, once", async () => {
    const user = new Types.ObjectId();
    const post = new Types.ObjectId();
    await Generation.collection.insertOne({ user, prompt: "p", content: "c", post });
    await Generation.collection.insertOne({ user, prompt: "p", content: "sans post" });

    expect(await migrateGenerationPosts()).toBe(1);

    const linked = await Generation.collection.findOne({ content: "c" });
    expect(linked!.posts.map(String)).toEqual([post.toString()]);
    expect(linked).not.toHaveProperty("post");
    const alone = await Generation.collection.findOne({ content: "sans post" });
    expect(alone).not.toHaveProperty("posts");
    expect(await migrateGenerationPosts()).toBe(0);
  });

  it("drops an empty link instead of listing it", async () => {
    await Generation.collection.insertOne({ user: new Types.ObjectId(), prompt: "p", content: "vide", post: null });

    await migrateGenerationPosts();

    const doc = await Generation.collection.findOne({ content: "vide" });
    expect(doc).not.toHaveProperty("post");
    expect(doc).not.toHaveProperty("posts");
  });
});
