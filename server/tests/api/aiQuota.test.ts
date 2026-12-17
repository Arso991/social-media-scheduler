import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { cloudinary } from "../../config/cloudinary.js";
import { AIUsage } from "../../models/AIUsage.js";
import { Campaign } from "../../models/Campaign.js";
import * as cloudflare from "../../services/images/cloudflare.js";
import * as textModel from "../../services/ai/textModel.js";
import { planCampaign } from "../../services/ai/campaignPlanner.js";
import { reserve, QuotaExceededError } from "../../services/aiQuota.js";
import { createUser } from "../helpers.js";

vi.mock("../../services/images/cloudflare.js", () => ({
  isAIImageConfigured: vi.fn(() => true),
  generateAIImage: vi.fn(async () => Buffer.from("png")),
}));
vi.mock("../../services/ai/textModel.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/ai/textModel.js")>()),
  generateJSON: vi.fn(),
}));
vi.mock("../../services/ai/campaignPlanner.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/ai/campaignPlanner.js")>()),
  planCampaign: vi.fn(),
}));

const STORED = "https://res.cloudinary.com/test-cloud/image/upload/v1/ai-generations/x.jpg";
const draft = { content: "Le café est prêt", imagePrompt: "coffee", imageKeywords: "coffee" };

const generate = (auth: string, body: object = {}) =>
  request(app).post("/api/posts/generate").set("Authorization", auth).send({ prompt: "Café", ...body });

beforeEach(() => {
  process.env.AI_TEXT_DAILY_LIMIT = "2";
  process.env.AI_IMAGE_DAILY_LIMIT = "1";
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(cloudinary.uploader, "upload_stream").mockImplementation(((_opts: any, cb: any) => ({
    end: () => cb(undefined, { secure_url: STORED }),
  })) as any);
  vi.mocked(textModel.generateJSON).mockReset().mockResolvedValue(draft);
  vi.mocked(cloudflare.generateAIImage).mockReset().mockResolvedValue(Buffer.from("png"));
});
afterEach(() => {
  delete process.env.AI_TEXT_DAILY_LIMIT;
  delete process.env.AI_IMAGE_DAILY_LIMIT;
});

describe("daily AI quota per user", () => {
  it("refuses with 429 past the limit, without calling the AI", async () => {
    const { auth } = await createUser();

    expect((await generate(auth)).status).toBe(200);
    expect((await generate(auth)).status).toBe(200);
    const third = await generate(auth);

    expect(third.status).toBe(429);
    expect(third.body.message).toBe("Vous avez utilisé vos 2 rédactions IA d'aujourd'hui. Vous pourrez en refaire demain.");
    expect(textModel.generateJSON).toHaveBeenCalledTimes(2);
  });

  it("keeps each user's quota separate", async () => {
    const first = await createUser();
    const second = await createUser();
    await generate(first.auth);
    await generate(first.auth);

    expect((await generate(second.auth)).status).toBe(200);
  });

  it("does not count a request the AI could not answer", async () => {
    const { auth } = await createUser();
    vi.mocked(textModel.generateJSON).mockRejectedValueOnce(new textModel.AIUnavailableError("Quota atteint"));

    expect((await generate(auth)).status).toBe(503);
    expect((await generate(auth)).status).toBe(200);
    expect((await generate(auth)).status).toBe(200);
  });

  it("never lets parallel requests go past the limit", async () => {
    const { user } = await createUser();
    process.env.AI_TEXT_DAILY_LIMIT = "3";

    const results = await Promise.allSettled(Array.from({ length: 8 }, () => reserve(user._id, "text")));

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(
      results.every((r) => r.status === "fulfilled" || r.reason instanceof QuotaExceededError),
    ).toBe(true);
    expect((await AIUsage.findOne({ user: user._id }))?.text).toBe(3);
  });

  it("still writes the post when the image quota is used up", async () => {
    const { auth } = await createUser();

    const withImage = await generate(auth, { generateImage: true });
    const noMoreImage = await generate(auth, { generateImage: true });

    expect(withImage.body.mediaUrl).toBe(STORED);
    expect(noMoreImage.status).toBe(200);
    expect(noMoreImage.body.content).toBe(draft.content);
    expect(noMoreImage.body.mediaUrl).toBeUndefined();
    expect(noMoreImage.body.imageError).toMatch(/vos 1 images IA d'aujourd'hui/);
    expect(cloudflare.generateAIImage).toHaveBeenCalledTimes(1);
  });

  it("limits AI images from the picker too, and gives back a failed one", async () => {
    const { auth } = await createUser();
    const image = () =>
      request(app).post("/api/images/generate").set("Authorization", auth).send({ prompt: "café" });

    vi.mocked(cloudflare.generateAIImage).mockRejectedValueOnce(new Error("Cloudflare down"));
    expect((await image()).status).toBe(503);
    expect((await image()).status).toBe(201);
    expect((await image()).status).toBe(429);
  });

  it("counts a whole campaign plan as one request", async () => {
    vi.mocked(planCampaign).mockResolvedValue({
      title: "Lancement",
      posts: [{ phase: "teasing", angle: "a", content: "Post" }],
    });
    const { user, auth } = await createUser();
    const campaign = () =>
      request(app)
        .post("/api/campaigns")
        .set("Authorization", auth)
        .send({
          topic: "Lancement",
          platforms: ["linkedin"],
          slots: [new Date(Date.now() + 86_400_000).toISOString()],
        });

    expect((await campaign()).status).toBe(201);
    expect((await campaign()).status).toBe(201);
    expect((await campaign()).status).toBe(429);
    expect(await Campaign.countDocuments({ user: user._id })).toBe(2);
  });

  it("tells the user what is left today", async () => {
    const { auth } = await createUser();
    await generate(auth, { generateImage: true });

    const res = await request(app).get("/api/usage").set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ text: { used: 1, limit: 2 }, image: { used: 1, limit: 1 } });
    expect(new Date(res.body.resetsAt).getTime()).toBeGreaterThan(Date.now());
  });
});
