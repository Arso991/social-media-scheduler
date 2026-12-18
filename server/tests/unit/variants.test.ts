import { describe, expect, it } from "vitest";
import { cleanVariants, textFor, VariantsError } from "../../services/variants.js";

describe("cleanVariants", () => {
  it("keeps only non-empty texts for the post's networks", () => {
    expect(cleanVariants({ linkedin: "  A ", twitter: "", foo: "x" }, ["linkedin", "twitter"])).toEqual({ linkedin: "A" });
  });

  it("reads a JSON string, as sent by a FormData", () => {
    expect(cleanVariants('{"facebook":"F"}', ["facebook"])).toEqual({ facebook: "F" });
  });

  it("treats nothing as no versions", () => {
    expect(cleanVariants(undefined, ["linkedin"])).toEqual({});
    expect(cleanVariants(null, ["linkedin"])).toEqual({});
  });

  it("ignores unknown networks, even when the post lists them", () => {
    expect(cleanVariants({ $where: "x", "a.b": "y", linkedin: "L" }, ["$where", "a.b", "linkedin"])).toEqual({ linkedin: "L" });
  });

  it("refuses invalid JSON and non-objects", () => {
    expect(() => cleanVariants("{oops", ["linkedin"])).toThrow(VariantsError);
    expect(() => cleanVariants(["a"], ["linkedin"])).toThrow(VariantsError);
  });

  it("refuses a text over 10 000 characters", () => {
    expect(() => cleanVariants({ linkedin: "x".repeat(10001) }, ["linkedin"])).toThrow("Texte trop long");
  });
});

describe("textFor", () => {
  it("uses the network's version, else the main text", () => {
    const post = { content: "C", variants: new Map([["linkedin", "L"]]) };
    expect(textFor(post, "linkedin")).toBe("L");
    expect(textFor(post, "facebook")).toBe("C");
  });

  it("accepts a plain object and ignores an empty version", () => {
    expect(textFor({ content: "C", variants: { twitter: "T", linkedin: "" } }, "twitter")).toBe("T");
    expect(textFor({ content: "C", variants: { linkedin: "" } }, "linkedin")).toBe("C");
    expect(textFor({ content: "C" }, "linkedin")).toBe("C");
  });
});
