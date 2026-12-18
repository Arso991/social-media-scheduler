import { describe, expect, it } from "vitest";
import { weekStart } from "../../services/veille/week.js";

describe("weekStart", () => {
  it("is the Monday 00:00 UTC of the week", () => {
    expect(weekStart(new Date("2026-12-20T23:59:59Z"))).toEqual(new Date("2026-12-14T00:00:00Z"));
    expect(weekStart(new Date("2026-12-21T00:00:00Z"))).toEqual(new Date("2026-12-21T00:00:00Z"));
    expect(weekStart(new Date("2026-12-23T15:00:00Z"))).toEqual(new Date("2026-12-21T00:00:00Z"));
  });
});
