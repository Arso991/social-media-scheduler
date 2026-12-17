import { describe, expect, it } from "vitest";
import { AIUnavailableError, normalizePlan } from "../../services/ai/campaignPlanner.js";

const post = (phase: string, content = "Texte") => ({ phase, angle: " Angle ", content });

describe("normalizePlan", () => {
  it("keeps exactly the requested number of posts, trimmed", () => {
    const plan = normalizePlan(
      { title: " Lancement ", posts: [post("teasing"), post("value"), post("cta")] },
      2,
      "secours",
    );
    expect(plan.title).toBe("Lancement");
    expect(plan.posts).toEqual([
      { phase: "teasing", angle: "Angle", content: "Texte" },
      { phase: "value", angle: "Angle", content: "Texte" },
    ]);
  });

  it("replaces an unknown phase and a missing title", () => {
    const plan = normalizePlan({ posts: [post("hype")] }, 1, "Ma boutique");
    expect(plan.posts[0].phase).toBe("value");
    expect(plan.title).toBe("Ma boutique");
  });

  it("refuses a plan with too few usable posts", () => {
    expect(() => normalizePlan({ posts: [post("cta"), post("cta", "  ")] }, 2, "x")).toThrow(
      AIUnavailableError,
    );
    expect(() => normalizePlan(null, 1, "x")).toThrow(AIUnavailableError);
  });
});
