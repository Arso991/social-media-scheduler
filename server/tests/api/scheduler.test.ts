import { beforeEach, describe, expect, it, vi } from "vitest";
import { runScheduler } from "../../services/schedulerService.js";
import { publishToInstagram } from "../../services/providers/instagram.js";
import { publishWithZernio } from "../../services/providers/zernio.js";
import { LinkedInAuthError, publishToLinkedIn } from "../../services/providers/linkedin.js";
import { Post } from "../../models/Post.js";
import { Account } from "../../models/Account.js";
import { ActivityLog } from "../../models/ActivityLog.js";
import { FacebookAuthError, publishToFacebook } from "../../services/providers/facebook.js";
import { renewInstagramTokensDaily } from "../../services/instagramTokens.js";
import {
  createDirectFacebookAccount,
  createDirectInstagramAccount,
  createDirectLinkedInAccount,
  createPost,
  createUser,
  createZernioAccount,
} from "../helpers.js";

vi.mock("../../services/providers/zernio.js", () => ({ publishWithZernio: vi.fn() }));
vi.mock("../../services/providers/linkedin.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/providers/linkedin.js")>()),
  publishToLinkedIn: vi.fn(),
}));

vi.mock("../../services/providers/facebook.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/providers/facebook.js")>()),
  publishToFacebook: vi.fn(),
}));

vi.mock("../../services/providers/instagram.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/providers/instagram.js")>()),
  publishToInstagram: vi.fn(),
}));

vi.mock("../../services/instagramTokens.js", () => ({ renewInstagramTokensDaily: vi.fn() }));

const zernioPublish = vi.mocked(publishWithZernio);
const facebookPublish = vi.mocked(publishToFacebook);
const linkedinPublish = vi.mocked(publishToLinkedIn);

const reload = (post: any) => Post.findById(post._id).lean();

describe("runScheduler", () => {
  beforeEach(() => {
    zernioPublish.mockReset().mockResolvedValue("zernio-post-1");
    linkedinPublish.mockReset().mockResolvedValue("urn:li:share:1");
    facebookPublish.mockReset().mockResolvedValue("page_1");
    vi.mocked(publishToInstagram).mockReset().mockResolvedValue("ig-media-1");
    vi.mocked(renewInstagramTokensDaily).mockReset().mockResolvedValue();
  });

  it("renews the Instagram tokens, and still publishes when that fails", async () => {
    const { user } = await createUser();
    await createZernioAccount(user);
    const post = await createPost(user);
    vi.mocked(renewInstagramTokensDaily).mockRejectedValue(new Error("Meta down"));
    vi.spyOn(console, "error").mockImplementationOnce(() => {});

    await runScheduler();

    expect(renewInstagramTokensDaily).toHaveBeenCalled();
    expect((await reload(post))?.status).toBe("published");
  });

  it("never waits for the Instagram renewal: a stuck one blocks no later publication", async () => {
    const { user } = await createUser();
    await createZernioAccount(user);
    vi.mocked(renewInstagramTokensDaily).mockReturnValue(new Promise(() => {}));

    expect(await runScheduler()).toMatchObject({ skipped: false });
    const post = await createPost(user);
    expect(await runScheduler()).toMatchObject({ processed: 1, skipped: false });
    expect((await reload(post))?.status).toBe("published");
  });

  it("publishes on Instagram directly", async () => {
    const { user } = await createUser();
    const ig = await createDirectInstagramAccount(user);
    const post = await createPost(user, {
      platforms: ["instagram"],
      mediaUrl: "https://res.cloudinary.com/x/image/upload/v1/a.jpg",
      mediaType: "image",
    });

    await runScheduler();

    const saved = await reload(post);
    expect(saved?.status).toBe("published");
    expect(saved?.externalPosts).toEqual([
      expect.objectContaining({ platform: "instagram", postId: "ig-media-1", account: ig._id }),
    ]);
  });

  it("publishes on a Facebook Page directly and skips Facebook on Zernio", async () => {
    const { user } = await createUser();
    const page = await createDirectFacebookAccount(user);
    await createZernioAccount(user, { platform: "facebook" });
    const post = await createPost(user, { platforms: ["facebook"] });

    await runScheduler();

    const saved = await reload(post);
    expect(saved?.status).toBe("published");
    expect(saved?.externalPosts).toEqual([
      expect.objectContaining({ platform: "facebook", postId: "page_1", account: page._id }),
    ]);
    expect(zernioPublish).not.toHaveBeenCalled();
    expect(facebookPublish.mock.calls[0][0].accessToken).toBeTruthy();
  });

  it("disconnects a Facebook Page whose access was revoked", async () => {
    const { user } = await createUser();
    const page = await createDirectFacebookAccount(user);
    facebookPublish.mockRejectedValue(new FacebookAuthError("Accès Facebook refusé, reconnectez la Page"));
    const post = await createPost(user, { platforms: ["facebook"] });

    await runScheduler();

    expect((await Account.findById(page._id))?.status).toBe("disconnected");
    const saved = await reload(post);
    expect(saved?.status).toBe("failed");
    expect(saved?.error).toContain("Accès Facebook refusé, reconnectez la Page");
  });

  it("publishes a due post through Zernio and records it", async () => {
    const { user } = await createUser();
    await createZernioAccount(user);
    const post = await createPost(user);

    await runScheduler();

    const saved = await reload(post);
    expect(saved).toMatchObject({ status: "published", zernioPostId: "zernio-post-1" });
    expect(saved?.publishedAt).toBeInstanceOf(Date);
    expect(saved?.error).toBeUndefined();
    expect(await ActivityLog.countDocuments({ actionType: "POST_PUBLISHED" })).toBe(1);
  });

  it("leaves posts that are not due yet alone", async () => {
    const { user } = await createUser();
    await createZernioAccount(user);
    const post = await createPost(user, { scheduledFor: new Date(Date.now() + 3_600_000) });

    await runScheduler();

    expect((await reload(post))?.status).toBe("scheduled");
    expect(zernioPublish).not.toHaveBeenCalled();
  });

  it("fails a post with no connected account instead of retrying it forever", async () => {
    const { user } = await createUser();
    await createZernioAccount(user, { status: "disconnected" });
    const post = await createPost(user);

    await runScheduler();

    const saved = await reload(post);
    expect(saved?.status).toBe("failed");
    expect(saved?.error).toMatch(/Aucun compte connecté/);
    expect(await ActivityLog.countDocuments({ actionType: "POST_FAILED" })).toBe(1);
  });

  it("only uses the post owner's accounts", async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();
    await createZernioAccount(other);
    const post = await createPost(user);

    await runScheduler();

    expect((await reload(post))?.status).toBe("failed");
    expect(zernioPublish).not.toHaveBeenCalled();
  });

  it("publishes LinkedIn directly and skips the same network on Zernio", async () => {
    const { user } = await createUser();
    await createZernioAccount(user, { platform: "linkedin" });
    const direct = await createDirectLinkedInAccount(user);
    const post = await createPost(user);

    await runScheduler();

    expect(zernioPublish).not.toHaveBeenCalled();
    expect(linkedinPublish).toHaveBeenCalledTimes(1);
    expect(String((linkedinPublish.mock.calls[0][0] as any)._id)).toBe(String(direct._id));
    const saved = await reload(post);
    expect(saved?.status).toBe("published");
    expect(saved?.externalPosts).toEqual([
      expect.objectContaining({ platform: "linkedin", postId: "urn:li:share:1" }),
    ]);
  });

  it("keeps the post published and notes the failure when one network fails", async () => {
    const { user } = await createUser();
    await createZernioAccount(user, { platform: "facebook" });
    await createDirectLinkedInAccount(user);
    const post = await createPost(user, { platforms: ["linkedin", "facebook"] });
    zernioPublish.mockRejectedValue(new Error("Zernio down"));

    await runScheduler();

    const saved = await reload(post);
    expect(saved?.status).toBe("published");
    expect(saved?.error).toMatch(/Échec partiel.*facebook.*Zernio down/);
    expect(await ActivityLog.countDocuments({ actionType: "POST_FAILED" })).toBe(1);
  });

  it("disconnects a LinkedIn account whose access was refused", async () => {
    const { user } = await createUser();
    const account = await createDirectLinkedInAccount(user);
    const post = await createPost(user);
    linkedinPublish.mockRejectedValue(new LinkedInAuthError("Accès LinkedIn expiré"));

    await runScheduler();

    expect((await reload(post))?.status).toBe("failed");
    expect((await Account.findById(account._id))?.status).toBe("disconnected");
  });

  it("marks posts stuck in publishing as failed, without republishing them", async () => {
    const { user } = await createUser();
    await createZernioAccount(user);
    const post = await createPost(user, {
      status: "publishing",
      publishingStartedAt: new Date(Date.now() - 11 * 60_000),
    });

    await runScheduler();

    const saved = await reload(post);
    expect(saved?.status).toBe("failed");
    expect(saved?.error).toMatch(/interrompue/);
    expect(zernioPublish).not.toHaveBeenCalled();
  });

  it("never publishes the same post twice when runs overlap", async () => {
    const { user } = await createUser();
    await createZernioAccount(user);
    await createPost(user);

    const [first, second] = await Promise.all([runScheduler(), runScheduler()]);

    expect(zernioPublish).toHaveBeenCalledTimes(1);
    expect([first.skipped, second.skipped]).toContain(true);
  });
});
