import zernio from "../../config/zernio.js";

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
      platforms: accounts.map((acc) => ({
        platform: acc.platform as any,
        accountId: acc.zernioAccountId!,
      })),
    },
  });

  const publishedPost = (response.data as any)?.post || response.data;
  if (!publishedPost) {
    throw new Error("Réponse Zernio sans post");
  }
  return (publishedPost._id || publishedPost.id) as string;
};
