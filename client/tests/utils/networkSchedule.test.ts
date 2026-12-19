import { describe, expect, it } from "vitest";
import { missingDate, scheduleComplete, scheduleDates, schedulePayload, withNetworks, type ScheduleValue } from "../../src/utils/networkSchedule";

const base: ScheduleValue = { mode: "together", date: "2030-01-07", time: "09:00", networks: {} };
const iso = (date: string, time: string) => new Date(`${date}T${time}`).toISOString();

describe("withNetworks", () => {
  it("adds the missing networks at the common date and drops the others", () => {
    const value = { ...base, networks: { linkedin: { date: "2030-01-08", time: "18:00" }, twitter: { date: "x", time: "y" } } };
    expect(withNetworks(value, ["linkedin", "facebook"]).networks).toEqual({
      linkedin: { date: "2030-01-08", time: "18:00" },
      facebook: { date: "2030-01-07", time: "09:00" },
    });
  });
});

describe("schedulePayload", () => {
  it("is null together, with no image of a network's own", () => {
    expect(schedulePayload(base, ["linkedin", "facebook"])).toBeNull();
    expect(schedulePayload(base, ["linkedin", "facebook"], {})).toBeNull();
  });

  it("splits at the common date when a network has its own image", () => {
    expect(schedulePayload(base, ["linkedin", "facebook"], { facebook: "f.jpg" })).toEqual([
      { platform: "linkedin", scheduledFor: iso("2030-01-07", "09:00") },
      { platform: "facebook", scheduledFor: iso("2030-01-07", "09:00"), mediaUrl: "f.jpg" },
    ]);
  });

  it("gives each network its own date, in the order of the networks", () => {
    const value: ScheduleValue = {
      ...base,
      mode: "perNetwork",
      networks: { facebook: { date: "2030-01-08", time: "12:30" }, linkedin: { date: "2030-01-07", time: "09:00" } },
    };
    expect(schedulePayload(value, ["linkedin", "facebook"])).toEqual([
      { platform: "linkedin", scheduledFor: iso("2030-01-07", "09:00") },
      { platform: "facebook", scheduledFor: iso("2030-01-08", "12:30") },
    ]);
  });

  it("ignores a network not chosen", () => {
    expect(schedulePayload(base, ["linkedin"], { facebook: "f.jpg" })).toBeNull();
  });
});

describe("scheduleComplete and scheduleDates", () => {
  const perNetwork: ScheduleValue = {
    ...base,
    mode: "perNetwork",
    networks: { linkedin: { date: "2030-01-07", time: "" }, facebook: { date: "2030-01-08", time: "12:30" } },
  };

  it("needs every date in use", () => {
    expect(scheduleComplete(base, ["linkedin", "facebook"])).toBe(true);
    expect(scheduleComplete({ ...base, time: "" }, ["linkedin"])).toBe(false);
    expect(scheduleComplete(perNetwork, ["linkedin", "facebook"])).toBe(false);
    expect(scheduleComplete(perNetwork, ["facebook"])).toBe(true);
  });

  it("lists the dates that will be used", () => {
    expect(scheduleDates(base, ["linkedin", "facebook"])).toEqual([new Date("2030-01-07T09:00")]);
    const both = { ...perNetwork, networks: { ...perNetwork.networks, linkedin: { date: "2030-01-07", time: "18:00" } } };
    expect(scheduleDates(both, ["linkedin", "facebook"])).toEqual([new Date("2030-01-07T18:00"), new Date("2030-01-08T12:30")]);
  });
});

describe("missingDate", () => {
  const value = { mode: "perNetwork" as const, date: "2026-12-21", time: "09:00", networks: { facebook: { date: "", time: "09:00" } } };

  it("flags a network whose own date is incomplete", () => {
    expect(missingDate(value, ["linkedin", "facebook"], "facebook")).toBe(true);
    expect(missingDate(value, ["linkedin", "facebook"], "linkedin")).toBe(false);
  });

  it("flags nothing when all go together or for a single network", () => {
    expect(missingDate({ ...value, mode: "together" }, ["linkedin", "facebook"], "facebook")).toBe(false);
    expect(missingDate(value, ["facebook"], "facebook")).toBe(false);
  });
});

describe("a single network left in perNetwork mode", () => {
  // Its own date was cleared, then the other network removed: only the common date shows
  const stale: ScheduleValue = { mode: "perNetwork", date: "2030-01-07", time: "09:00", networks: { linkedin: { date: "", time: "" } } };

  it("uses the common date, the one on screen", () => {
    expect(scheduleComplete(stale, ["linkedin"])).toBe(true);
    expect(scheduleDates(stale, ["linkedin"])).toEqual([new Date("2030-01-07T09:00")]);
    expect(schedulePayload(stale, ["linkedin"])).toBeNull();
  });

  it("still gives a post of its own for its own image, at the common date", () => {
    expect(schedulePayload(stale, ["linkedin"], { linkedin: "https://x/i.jpg" })).toEqual([
      { platform: "linkedin", scheduledFor: iso("2030-01-07", "09:00"), mediaUrl: "https://x/i.jpg" },
    ]);
  });
});
