import { describe, expect, it, vi } from "vitest";
import { MAX_IMAGE_PROMPT, toEnglishImagePrompt } from "../../services/ai/imagePrompt.js";

describe("toEnglishImagePrompt", () => {
  it("returns the English prompt the model gives", async () => {
    const translate = vi.fn(async (_p: string, accept: any) => accept({ prompt: "  A red scarf  " }));
    expect(await toEnglishImagePrompt("Un foulard rouge", translate as any)).toBe("A red scarf");
    expect(translate.mock.calls[0][0]).toContain('"""Un foulard rouge"""');
  });

  it("falls back to the original text when the model fails or answers nothing usable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const down = vi.fn(async () => Promise.reject(new Error("down")));
    const empty = vi.fn(async (_p: string, accept: any) => accept({ prompt: "" }));

    expect(await toEnglishImagePrompt(" Un foulard rouge ", down as any)).toBe("Un foulard rouge");
    expect(await toEnglishImagePrompt("Un foulard rouge", empty as any)).toBe("Un foulard rouge");
  });

  it("caps a very long description", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const down = vi.fn(async () => Promise.reject(new Error("down")));
    expect(await toEnglishImagePrompt("a".repeat(5000), down as any)).toHaveLength(MAX_IMAGE_PROMPT);
  });
});
