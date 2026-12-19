import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseSchedule, ScheduleError } from "../../services/postSchedule.js";

const OURS = "https://res.cloudinary.com/test-cloud/image/upload/v1/social-scheduler/a.jpg";
const at = "2030-01-07T09:00:00.000Z";

beforeEach(() => {
  process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
});
afterEach(() => {
  delete process.env.CLOUDINARY_CLOUD_NAME;
});

describe("parseSchedule", () => {
  it("is null when there is none", () => {
    expect(parseSchedule(undefined)).toBeNull();
    expect(parseSchedule("")).toBeNull();
  });

  it("reads a list or its JSON string from a FormData", () => {
    const list = [
      { platform: "linkedin", scheduledFor: at },
      { platform: "facebook", scheduledFor: at, mediaUrl: OURS },
    ];
    const expected = [
      { platform: "linkedin", scheduledFor: new Date(at) },
      { platform: "facebook", scheduledFor: new Date(at), mediaUrl: OURS },
    ];
    expect(parseSchedule(list)).toEqual(expected);
    expect(parseSchedule(JSON.stringify(list))).toEqual(expected);
  });

  it.each([
    ["an empty list", []],
    ["an unknown network", [{ platform: "myspace", scheduledFor: at }]],
    ["a network twice", [{ platform: "linkedin", scheduledFor: at }, { platform: "linkedin", scheduledFor: at }]],
    ["an unreadable date", [{ platform: "linkedin", scheduledFor: "demain" }]],
    ["an image from elsewhere", [{ platform: "linkedin", scheduledFor: at, mediaUrl: "https://example.com/a.jpg" }]],
    ["broken JSON", "[{"],
  ])("refuses %s", (_name, value) => {
    expect(() => parseSchedule(value)).toThrow(ScheduleError);
  });
});
