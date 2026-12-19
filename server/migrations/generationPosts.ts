import { Generation } from "../models/Generation.js";

// A generation used to link one post (`post`); it now links a list (`posts`).
// Runs at start-up, does nothing once every document is converted.
export const migrateGenerationPosts = async (): Promise<number> => {
  const { modifiedCount } = await Generation.collection.updateMany({ post: { $type: "objectId" } }, [
    { $set: { posts: ["$post"] } },
    { $unset: "post" },
  ]);
  // An empty link (null) is simply dropped
  await Generation.collection.updateMany({ post: { $exists: true } }, { $unset: { post: "" } });
  return modifiedCount;
};
