import { describe, expect, it } from "vitest";
import { nextMonday, relativeWhen } from "../../src/utils/relativeWhen";

const NOW = new Date(2026, 11, 18, 10, 0); // vendredi 18 décembre 2026, 10 h
const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0);

describe("relativeWhen", () => {
  it("says when a date is past", () => {
    expect(relativeWhen(at(18, 9), NOW)).toEqual({ key: "past" });
  });

  it("names the part of today and tomorrow", () => {
    expect(relativeWhen(at(18, 20), NOW)).toEqual({ key: "today_evening" });
    expect(relativeWhen(at(18, 14), NOW)).toEqual({ key: "today_afternoon" });
    expect(relativeWhen(at(19, 9), NOW)).toEqual({ key: "tomorrow_morning" });
  });

  it("counts the days and names the weekday within a week", () => {
    expect(relativeWhen(at(21, 19), NOW)).toEqual({
      key: "soon",
      params: { count: 3, weekday: "lundi", period: "evening" },
    });
  });

  it("names the weekday in the interface language", () => {
    expect(relativeWhen(at(21, 19), NOW, "en").params?.weekday).toBe("Monday");
  });

  it("only counts the days further away", () => {
    expect(relativeWhen(at(30, 9), NOW)).toEqual({ key: "later", params: { count: 12 } });
  });
});

describe("nextMonday", () => {
  it("is the Monday after today, even on a Monday", () => {
    expect(nextMonday(NOW)).toEqual(new Date(2026, 11, 21));
    expect(nextMonday(new Date(2026, 11, 21, 8))).toEqual(new Date(2026, 11, 28));
  });
});
