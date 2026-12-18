import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { User } from "../../models/User.js";
import * as textModel from "../../services/ai/textModel.js";
import { createUser } from "../helpers.js";

vi.mock("../../services/ai/textModel.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/ai/textModel.js")>()),
  generateJSON: vi.fn(),
}));

describe("onboarding and business profile", () => {
  beforeEach(() => {
    vi.mocked(textModel.generateJSON).mockReset().mockResolvedValue({
      content: "Bienvenue",
      imagePrompt: "shop",
      imageKeywords: "shop",
    });
  });

  it("starts a new account in onboarding, but not an older one", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Awa", email: "awa@example.com", password: "motdepasse1" });
    const { auth } = await createUser(); // created without the field, like older accounts

    expect(res.body.data.onboardingDone).toBe(false);
    const me = await request(app).get("/api/auth/me").set("Authorization", auth);
    expect(me.status).toBe(200);
    expect(me.body.onboardingDone).toBeUndefined();
    expect(me.body.password).toBeUndefined();
  });

  it("saves the business and finishes onboarding", async () => {
    const { user, auth } = await createUser({ onboardingDone: false });

    const res = await request(app)
      .patch("/api/auth/me")
      .set("Authorization", auth)
      .send({ business: { sector: "fashion", description: "Tissus wax à Cotonou" }, onboardingDone: true });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      business: { sector: "fashion", description: "Tissus wax à Cotonou" },
      onboardingDone: true,
    });
    expect(res.body.password).toBeUndefined();
    expect((await User.findById(user._id))?.onboardingDone).toBe(true);
  });

  it("saves a sector the user wrote themselves", async () => {
    const { auth } = await createUser();

    const res = await request(app)
      .patch("/api/auth/me")
      .set("Authorization", auth)
      .send({ business: { sector: "other", customSector: "Développement web", description: "Sites pour PME" } });

    expect(res.status).toBe(200);
    expect(res.body.business).toEqual({
      sector: "other",
      customSector: "Développement web",
      description: "Sites pour PME",
    });
  });

    it("refuses bad input, and onboarding cannot be restarted", async () => {
    const { user, auth } = await createUser({ onboardingDone: true });

    const bad = await request(app)
      .patch("/api/auth/me")
      .set("Authorization", auth)
      .send({ business: { sector: "pirates" } });
    await request(app).patch("/api/auth/me").set("Authorization", auth).send({ onboardingDone: false });

    expect(bad.status).toBe(400);
    expect(bad.body.message).toBe("Secteur d'activité inconnu");
    expect((await User.findById(user._id))?.onboardingDone).toBe(true);
  });

  it("writes posts from the user's field of expertise", async () => {
    const { auth } = await createUser({
      business: { sector: "food", description: "Maquis à Abidjan, attiéké poisson" },
    });

    await request(app).post("/api/posts/generate").set("Authorization", auth).send({ prompt: "Menu du jour" });

    const prompt = vi.mocked(textModel.generateJSON).mock.calls[0][0];
    expect(prompt).toContain("Sector: restauration, alimentation.");
    expect(prompt).toContain("Maquis à Abidjan, attiéké poisson");
  });
});
