import { beforeEach, describe, expect, it, vi } from "vitest";
import zernio from "../../config/zernio.js";
import { publishWithZernio } from "../../services/providers/zernio.js";

vi.mock("../../config/zernio.js", () => ({ default: { posts: { createPost: vi.fn() } } }));

const createPost = vi.mocked(zernio.posts.createPost);

describe("publishWithZernio", () => {
  beforeEach(() => {
    createPost.mockReset().mockResolvedValue({ data: { post: { _id: "z1" } } } as any);
  });

  it("sends each network its own version in one call, the main text otherwise", async () => {
    const id = await publishWithZernio(
      { content: "C", variants: { twitter: "T" } },
      [
        { platform: "twitter", zernioAccountId: "acc-x" },
        { platform: "linkedin", zernioAccountId: "acc-li" },
      ],
    );

    expect(id).toBe("z1");
    expect(createPost).toHaveBeenCalledTimes(1);
    const { body } = createPost.mock.calls[0][0] as any;
    expect(body.content).toBe("C");
    expect(body.platforms).toEqual([
      { platform: "twitter", accountId: "acc-x", customContent: "T" },
      { platform: "linkedin", accountId: "acc-li" },
    ]);
  });
});
