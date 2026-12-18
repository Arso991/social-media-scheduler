import { describe, expect, it } from "vitest";
import { sameVariants } from "../../src/utils/variants";

describe("sameVariants", () => {
  it("ignores the order of the networks", () => {
    expect(sameVariants({ linkedin: "L", twitter: "T" }, { twitter: "T", linkedin: "L" })).toBe(true);
  });

  it("sees a changed, added or removed version", () => {
    expect(sameVariants({ linkedin: "L" }, { linkedin: "L2" })).toBe(false);
    expect(sameVariants({ linkedin: "L" }, { linkedin: "L", twitter: "T" })).toBe(false);
    expect(sameVariants({}, undefined)).toBe(true);
  });
});
