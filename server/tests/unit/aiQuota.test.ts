import { describe, expect, it } from "vitest";
import { dailyLimit, nextReset, usageDay } from "../../services/aiQuota.js";

describe("dailyLimit", () => {
  it("uses the defaults when nothing usable is set", () => {
    expect(dailyLimit("text", {})).toBe(20);
    expect(dailyLimit("image", { AI_IMAGE_DAILY_LIMIT: "" })).toBe(5);
    expect(dailyLimit("text", { AI_TEXT_DAILY_LIMIT: "beaucoup" })).toBe(20);
    expect(dailyLimit("text", { AI_TEXT_DAILY_LIMIT: "-3" })).toBe(20);
    expect(dailyLimit("text", { AI_TEXT_DAILY_LIMIT: "2.5" })).toBe(20);
  });

  it("reads the limit from the environment, 0 included", () => {
    expect(dailyLimit("text", { AI_TEXT_DAILY_LIMIT: "50" })).toBe(50);
    expect(dailyLimit("image", { AI_IMAGE_DAILY_LIMIT: "0" })).toBe(0);
  });
});

describe("usage day", () => {
  it("counts in UTC and resets at the next UTC midnight", () => {
    const lateEvening = new Date("2026-12-31T23:30:00Z");
    expect(usageDay(lateEvening)).toBe("2026-12-31");
    expect(nextReset(lateEvening).toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });
});
