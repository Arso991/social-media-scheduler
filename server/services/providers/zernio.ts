import zernio from "../../config/zernio.js";
import { textFor } from "../variants.js";

// Publishes the post to every given account through Zernio in one call and
// returns Zernio's post id.
export const publishWithZernio = async (post: any, accounts: any[]) => {
  const response = await zernio.posts.createPost({
    body: {
      content: post.content,
      publishNow: true,
      ...(post.mediaUrl
        ? {
            mediaItems: [
              { type: post.mediaType || "image", url: post.mediaUrl },
            ],
          }
        : {}),
      // One call for every network; each gets its own version when it has one
      platforms: accounts.map((acc) => {
        const text = textFor(post, acc.platform);
        return {
          platform: acc.platform as any,
          accountId: acc.zernioAccountId!,
          ...(text !== post.content ? { customContent: text } : {}),
        };
      }),
    },
  });

  const publishedPost = (response.data as any)?.post || response.data;
  if (!publishedPost) {
    throw new Error("Réponse Zernio sans post");
  }
  return (publishedPost._id || publishedPost.id) as string;
};
