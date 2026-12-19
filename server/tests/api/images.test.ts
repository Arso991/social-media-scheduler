import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { cloudinary } from "../../config/cloudinary.js";
import { Generation } from "../../models/Generation.js";
import * as cloudflare from "../../services/images/cloudflare.js";
import * as pixabay from "../../services/images/pixabay.js";
import * as textModel from "../../services/ai/textModel.js";
import { createUser } from "../helpers.js";

vi.mock("../../services/images/cloudflare.js", () => ({
  isAIImageConfigured: vi.fn(() => true),
  generateAIImage: vi.fn(async () => Buffer.from("png")),
}));
vi.mock("../../services/images/pixabay.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/images/pixabay.js")>()),
  isStockConfigured: vi.fn(() => true),
  searchStockPhotos: vi.fn(async () => [{ id: "1", url: "https://pixabay.com/get/a.jpg" }]),
}));
vi.mock("../../services/ai/textModel.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/ai/textModel.js")>()),
  generateJSON: vi.fn(),
}));

const STORED = "https://res.cloudinary.com/test-cloud/image/upload/v1/ai-generations/x.jpg";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(cloudinary.uploader, "upload").mockResolvedValue({ secure_url: STORED } as any);
  vi.spyOn(cloudinary.uploader, "upload_stream").mockImplementation(((_opts: any, cb: any) => ({
    end: () => cb(undefined, { secure_url: STORED }),
  })) as any);
});
afterEach(() => {
  vi.mocked(cloudflare.isAIImageConfigured).mockReturnValue(true);
  vi.mocked(cloudflare.generateAIImage).mockReset().mockResolvedValue(Buffer.from("png"));
  vi.mocked(pixabay.isStockConfigured).mockReturnValue(true);
});

describe("/api/images", () => {
  it("tells the picker what is available", async () => {
    vi.mocked(cloudflare.isAIImageConfigured).mockReturnValue(false);
    const { auth } = await createUser();
    const res = await request(app).get("/api/images/options").set("Authorization", auth);
    expect(res.body).toEqual({ stock: true, ai: false });
  });

  it("searches stock photos, and needs keywords and a key", async () => {
    const { auth } = await createUser();

    const ok = await request(app).get("/api/images/search?q=café").set("Authorization", auth);
    const empty = await request(app).get("/api/images/search?q=").set("Authorization", auth);
    vi.mocked(pixabay.isStockConfigured).mockReturnValue(false);
    const off = await request(app).get("/api/images/search?q=café").set("Authorization", auth);

    expect(ok.body).toHaveLength(1);
    expect(pixabay.searchStockPhotos).toHaveBeenCalledWith("café");
    expect(empty.status).toBe(400);
    expect(off.status).toBe(503);
  });

  it("copies only a Pixabay photo to our storage", async () => {
    const { auth } = await createUser();

    const ok = await request(app)
      .post("/api/images/stock")
      .set("Authorization", auth)
      .send({ url: "https://pixabay.com/get/a.jpg" });
    const foreign = await request(app)
      .post("/api/images/stock")
      .set("Authorization", auth)
      .send({ url: "https://example.com/a.jpg" });

    expect(ok.status).toBe(201);
    expect(ok.body).toEqual({ mediaUrl: STORED, mediaType: "image" });
    expect(cloudinary.uploader.upload).toHaveBeenCalledWith("https://pixabay.com/get/a.jpg", {
      resource_type: "image",
      folder: "social-scheduler",
    });
    expect(foreign.status).toBe(400);
  });

  it("creates an AI image, and explains when the quota is reached", async () => {
    const { auth } = await createUser();

    const ok = await request(app)
      .post("/api/images/generate")
      .set("Authorization", auth)
      .send({ prompt: "a coffee shop in Cotonou" });
    vi.mocked(cloudflare.generateAIImage).mockRejectedValue(new Error("429"));
    const quota = await request(app)
      .post("/api/images/generate")
      .set("Authorization", auth)
      .send({ prompt: "a coffee shop" });

    expect(ok.status).toBe(201);
    expect(ok.body.mediaUrl).toBe(STORED);
    expect(quota.status).toBe(503);
    expect(quota.body.message).toMatch(/photo libre/);
  });
});

describe("POST /api/posts/generate", () => {
  const draft = { content: "Le café est prêt ☕", imagePrompt: "coffee", imageKeywords: "coffee cup" };

  it("writes the post with the user's own tone and an AI image", async () => {
    vi.mocked(textModel.generateJSON).mockResolvedValue(draft);
    const { user, auth } = await createUser();

    const res = await request(app)
      .post("/api/posts/generate")
      .set("Authorization", auth)
      .send({ prompt: "Ouverture du café", tone: "chaleureux et un brin taquin", generateImage: true });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ content: draft.content, mediaUrl: STORED, imageKeywords: "coffee cup" });
    expect(vi.mocked(textModel.generateJSON).mock.calls[0][0]).toContain("Tone: chaleureux et un brin taquin.");
    expect(await Generation.countDocuments({ user: user._id, tone: "chaleureux et un brin taquin" })).toBe(1);
  });

  it("keeps the image description in French and sends it to the image model in English", async () => {
    const french = { ...draft, imagePrompt: "Une tasse de café fumante sur un comptoir en bois", imageKeywords: "café tasse" };
    vi.mocked(textModel.generateJSON).mockImplementation(async (prompt: string, accept: any) =>
      prompt.startsWith("Turn this image description")
        ? accept({ prompt: "A steaming cup of coffee on a wooden counter, warm morning light" })
        : french,
    );
    const { auth } = await createUser();

    const res = await request(app)
      .post("/api/posts/generate")
      .set("Authorization", auth)
      .send({ prompt: "Ouverture du café", generateImage: true });

    expect(res.body).toMatchObject({ imagePrompt: french.imagePrompt, imageKeywords: "café tasse", mediaUrl: STORED });
    expect(cloudflare.generateAIImage).toHaveBeenCalledWith(
      "A steaming cup of coffee on a wooden counter, warm morning light",
    );
    expect(vi.mocked(textModel.generateJSON).mock.calls[0][0]).toMatch(/description in French/);
  });

  it("translates the description typed in the picker, and sends it as is if translation fails", async () => {
    const { auth } = await createUser();
    const image = (prompt: string) =>
      request(app).post("/api/images/generate").set("Authorization", auth).send({ prompt });

    vi.mocked(textModel.generateJSON).mockImplementationOnce(async (_p: string, accept: any) =>
      accept({ prompt: "A red wax scarf" }),
    );
    expect((await image("Un foulard en wax rouge")).status).toBe(201);
    expect(cloudflare.generateAIImage).toHaveBeenLastCalledWith("A red wax scarf");

    vi.mocked(textModel.generateJSON).mockRejectedValueOnce(new textModel.AIUnavailableError("down"));
    expect((await image("Un foulard en wax bleu")).status).toBe(201);
    expect(cloudflare.generateAIImage).toHaveBeenLastCalledWith("Un foulard en wax bleu");
  });

  it("still returns the text when the image fails", async () => {
    vi.mocked(textModel.generateJSON).mockResolvedValue(draft);
    vi.mocked(cloudflare.generateAIImage).mockRejectedValue(new Error("quota"));
    const { auth } = await createUser();

    const res = await request(app)
      .post("/api/posts/generate")
      .set("Authorization", auth)
      .send({ prompt: "Ouverture du café", generateImage: true });

    expect(res.status).toBe(200);
    expect(res.body.mediaUrl).toBeUndefined();
    expect(res.body.imageError).toMatch(/photo libre/);
  });

  it("answers 503 when no AI is available, 400 without a prompt", async () => {
    vi.mocked(textModel.generateJSON).mockRejectedValue(new textModel.AIUnavailableError("Quota atteint"));
    const { auth } = await createUser();

    const down = await request(app).post("/api/posts/generate").set("Authorization", auth).send({ prompt: "x" });
    const empty = await request(app).post("/api/posts/generate").set("Authorization", auth).send({});

    expect(down.status).toBe(503);
    expect(empty.status).toBe(400);
  });
});

describe("POST /api/images/upload", () => {
  const upload = (auth: string) => request(app).post("/api/images/upload").set("Authorization", auth);

  it("stores an image of the user's and gives its address", async () => {
    const { auth } = await createUser();
    const res = await upload(auth).attach("media", Buffer.from("png"), { filename: "a.png", contentType: "image/png" });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ mediaUrl: STORED, mediaType: "image" });
    expect(cloudinary.uploader.upload_stream).toHaveBeenCalledWith(
      { resource_type: "image", folder: "social-scheduler" },
      expect.any(Function),
    );
  });

  it("refuses a file that is not an image, or no file", async () => {
    const { auth } = await createUser();
    const text = await upload(auth).attach("media", Buffer.from("x"), { filename: "a.txt", contentType: "text/plain" });
    expect(text.status).toBe(400);
    expect((await upload(auth)).status).toBe(400);
    expect(cloudinary.uploader.upload_stream).not.toHaveBeenCalled();
  });

  it("answers 502 when the storage fails", async () => {
    const { auth } = await createUser();
    vi.mocked(cloudinary.uploader.upload_stream).mockImplementation(((_o: any, cb: any) => ({
      end: () => cb(new Error("down")),
    })) as any);
    const res = await upload(auth).attach("media", Buffer.from("png"), { filename: "a.png", contentType: "image/png" });
    expect(res.status).toBe(502);
  });
});

describe("POST /api/images/upload, size", () => {
  it("refuses an image over 10 MB without storing it", async () => {
    const { auth } = await createUser();
    const res = await request(app)
      .post("/api/images/upload")
      .set("Authorization", auth)
      .attach("media", Buffer.alloc(10 * 1024 * 1024 + 1), { filename: "big.png", contentType: "image/png" });
    expect(res.status).toBe(413);
    expect(res.body.message).toMatch(/10 Mo/);
    expect(cloudinary.uploader.upload_stream).not.toHaveBeenCalled();
  });
});
