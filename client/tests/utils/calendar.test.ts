import { describe, expect, it } from "vitest";
import { campaignSlots, dayKey, monthGrid, moveToDay, timeKey } from "../../src/utils/calendar";

describe("monthGrid", () => {
  it("covers whole weeks from Monday to Sunday", () => {
    // December 2026 starts on a Tuesday and ends on a Thursday
    const days = monthGrid(new Date(2026, 11, 16));
    expect(dayKey(days[0])).toBe("2026-11-30");
    expect(dayKey(days[days.length - 1])).toBe("2027-01-03");
    expect(days).toHaveLength(35);
    expect(days[0].getDay()).toBe(1);
  });

  it("does not add a week when the month starts on a Monday", () => {
    // June 2026 starts on a Monday
    expect(dayKey(monthGrid(new Date(2026, 5, 10))[0])).toBe("2026-06-01");
  });
});

describe("moveToDay", () => {
  it("keeps the time of day", () => {
    const moved = moveToDay(new Date(2026, 11, 16, 9, 30), new Date(2026, 11, 24));
    expect(dayKey(moved)).toBe("2026-12-24");
    expect(timeKey(moved)).toBe("09:30");
  });
});

describe("campaignSlots", () => {
  it("spreads the posts of each week evenly, at the chosen time", () => {
    const slots = campaignSlots("2026-12-21", 2, 3, "09:30");
    expect(slots.map(dayKey)).toEqual([
      "2026-12-21",
      "2026-12-23",
      "2026-12-25",
      "2026-12-28",
      "2026-12-30",
      "2027-01-01",
    ]);
    expect(slots.every((d) => timeKey(d) === "09:30")).toBe(true);
  });

  it("posts every day with 7 per week", () => {
    expect(campaignSlots("2026-12-21", 1, 7, "18:00").map(dayKey)).toHaveLength(7);
    expect(new Set(campaignSlots("2026-12-21", 1, 7, "18:00").map(dayKey)).size).toBe(7);
  });
});
