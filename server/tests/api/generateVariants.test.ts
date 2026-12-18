import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../../app.js";
import * as textModel from "../../services/ai/textModel.js";
import { Generation } from "../../models/Generation.js";
import { createUser } from "../helpers.js";

vi.mock("../../services/ai/textModel.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/ai/textModel.js")>()),
  generateJSON: vi.fn(),
}));

const generateJSON = vi.mocked(textModel.generateJSON);
// Runs the controller's own `accept` on what the model "answered"
const answer = (raw: unknown) =>
  generateJSON.mockImplementation(async (_prompt: string, accept: any) => accept(raw));

const generate = (auth: string, body: object) =>
  request(app).post("/api/posts/generate").set("Authorization", auth).send({ prompt: "Nouveau café", ...body });

describe("POST /api/posts/generate, one version per network", () => {
  beforeEach(() => {
    generateJSON.mockReset();
  });

  it("writes a version for each network asked, the first one as main text", async () => {
    const { auth } = await createUser();
    answer({ variants: { linkedin: "L", twitter: "T" }, imagePrompt: "p", imageKeywords: ["café"] });

    const res = await generate(auth, { platforms: ["linkedin", "twitter", "tiktok", "linkedin"] });

    expect(res.status).toBe(200);
    expect(res.body.platforms).toEqual(["linkedin", "twitter"]);
    expect(res.body.variants).toEqual({ linkedin: "L", twitter: "T" });
    expect(res.body.content).toBe("L");
    const saved = await Generation.findById(res.body._id).lean();
    expect(saved?.variants).toEqual({ linkedin: "L", twitter: "T" });
  });

  it("tells the model each network's rules", async () => {
    const { auth } = await createUser();
    answer({ variants: { linkedin: "L", twitter: "T" }, imagePrompt: "p", imageKeywords: "café" });

    await generate(auth, { platforms: ["linkedin", "twitter"] });

    const prompt = generateJSON.mock.calls[0][0] as string;
    expect(prompt).toContain('"linkedin"');
    expect(prompt).toContain('"twitter"');
    expect(prompt).toContain("280");
    expect(prompt).not.toContain('"instagram"');
  });

  it("keeps an answer missing a version: that network uses the main text", async () => {
    const { auth } = await createUser();
    answer({ variants: { twitter: "T" }, imagePrompt: "p", imageKeywords: "café" });

    const res = await generate(auth, { platforms: ["linkedin", "twitter"] });

    expect(res.status).toBe(200);
    expect(res.body.variants).toEqual({ twitter: "T" });
    expect(res.body.content).toBe("T");
  });

  it("refuses an answer without any version, so the next model is tried", async () => {
    const { auth } = await createUser();
    let refused: unknown;
    generateJSON.mockImplementation(async (_prompt: string, accept: any) => {
      try {
        accept({ variants: {} });
      } catch (error) {
        refused = error;
      }
      return accept({ variants: { linkedin: "L" } });
    });

    expect((await generate(auth, { platforms: ["linkedin", "twitter"] })).status).toBe(200);
    expect(refused).toBeInstanceOf(Error);
  });

  it("writes a single text when no network is asked", async () => {
    const { auth } = await createUser();
    answer({ content: "Un seul texte", imagePrompt: "p", imageKeywords: "café" });

    const res = await generate(auth, {});

    expect(res.status).toBe(200);
    expect(res.body.content).toBe("Un seul texte");
    expect(res.body.variants ?? {}).toEqual({});
  });
});
