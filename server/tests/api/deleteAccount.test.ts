import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import app from "../../app.js";
import zernio from "../../config/zernio.js";
import { cloudinary } from "../../config/cloudinary.js";
import { User } from "../../models/User.js";
import { Account } from "../../models/Account.js";
import { Post } from "../../models/Post.js";
import { Generation } from "../../models/Generation.js";
import { ActivityLog } from "../../models/ActivityLog.js";
import { PendingFacebookPages } from "../../models/PendingFacebookPages.js";
import { AIUsage } from "../../models/AIUsage.js";
import { Veille } from "../../models/Veille.js";
import {
  createDirectLinkedInAccount,
  createPost,
  createUser,
  createZernioAccount,
} from "../helpers.js";

const PASSWORD = "motdepasse1";
const media = (path: string) => `https://res.cloudinary.com/test-cloud/image/upload/v1/${path}`;

const setup = async (overrides: Record<string, unknown> = {}) =>
  createUser({ password: await bcrypt.hash(PASSWORD, 4), ...overrides });

describe("DELETE /api/auth/me", () => {
  beforeEach(() => {
    process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
    vi.spyOn(zernio.accounts, "deleteAccount").mockResolvedValue({} as any);
    vi.spyOn(zernio.profiles, "deleteProfile").mockResolvedValue({} as any);
    vi.spyOn(cloudinary.api, "delete_resources").mockResolvedValue({} as any);
  });

  it("refuses without the right password and keeps everything", async () => {
    const { user, auth } = await setup();

    const missing = await request(app).delete("/api/auth/me").set("Authorization", auth);
    const wrong = await request(app)
      .delete("/api/auth/me")
      .set("Authorization", auth)
      .send({ password: "mauvais" });

    expect(missing.status).toBe(400);
    expect(wrong.status).toBe(401);
    expect(await User.exists({ _id: user._id })).toBeTruthy();
  });

  it("deletes the user, their data, Zernio accounts and profile, and media", async () => {
    const { user, auth } = await setup({ zernioProfileId: "prof-1" });
    const { user: other } = await createUser();
    const zAccount = await createZernioAccount(user);
    await createDirectLinkedInAccount(user);
    await createPost(user, { mediaUrl: media("social-scheduler/a.jpg"), mediaType: "image" });
    await Generation.create({
      user: user._id,
      prompt: "p",
      content: "c",
      mediaUrl: media("ai-generations/b.png"),
      mediaByPlatform: { facebook: media("social-scheduler/c.jpg") },
    });
    await ActivityLog.create({ user: user._id, actionType: "POST_PUBLISHED", description: "x" });
    await AIUsage.create({ user: user._id, day: "2026-12-17", text: 3 });
    await Veille.create({ user: user._id, week: new Date("2026-12-14T00:00:00Z"), status: "ready" });
    await PendingFacebookPages.store(user._id, [{ id: "p", name: "Page", accessToken: "t" }]);
    const otherPost = await createPost(other);

    const res = await request(app)
      .delete("/api/auth/me")
      .set("Authorization", auth)
      .send({ password: PASSWORD });

    expect(res.status).toBe(204);
    expect(zernio.accounts.deleteAccount).toHaveBeenCalledWith({
      path: { accountId: zAccount.zernioAccountId },
    });
    expect(zernio.profiles.deleteProfile).toHaveBeenCalledWith({ path: { profileId: "prof-1" } });
    expect(cloudinary.api.delete_resources).toHaveBeenCalledWith(
      ["social-scheduler/a", "ai-generations/b", "social-scheduler/c"],
      { resource_type: "image" },
    );
    expect(await User.exists({ _id: user._id })).toBeNull();
    for (const model of [Account, Post, Generation, ActivityLog, AIUsage, PendingFacebookPages, Veille] as any[]) {
      expect(await model.countDocuments({ user: user._id })).toBe(0);
    }
    expect(await Post.exists({ _id: otherPost._id })).toBeTruthy();
  });

  it("keeps a Zernio profile another user still shares", async () => {
    const { auth } = await setup({ zernioProfileId: "shared" });
    await createUser({ zernioProfileId: "shared" });

    await request(app).delete("/api/auth/me").set("Authorization", auth).send({ password: PASSWORD });

    expect(zernio.profiles.deleteProfile).not.toHaveBeenCalled();
  });

  it("still deletes the account when a provider fails", async () => {
    const { user, auth } = await setup({ zernioProfileId: "prof-2" });
    await createZernioAccount(user);
    vi.mocked(zernio.accounts.deleteAccount).mockRejectedValue(new Error("Zernio down"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await request(app)
      .delete("/api/auth/me")
      .set("Authorization", auth)
      .send({ password: PASSWORD });

    expect(res.status).toBe(204);
    expect(await User.exists({ _id: user._id })).toBeNull();
  });

  it("rejects the old session token once the account is gone", async () => {
    const { auth } = await setup();
    await request(app).delete("/api/auth/me").set("Authorization", auth).send({ password: PASSWORD });

    const res = await request(app).get("/api/accounts").set("Authorization", auth);
    expect(res.status).toBe(401);
  });
});
