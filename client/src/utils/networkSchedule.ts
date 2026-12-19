// When each network of a post goes out: all together (one post), or each at
// its own date (one post per network, created in one request by the server).
export type NetworkWhen = { date: string; time: string };
export type ScheduleValue = {
  mode: "together" | "perNetwork";
  date: string;
  time: string;
  networks: Record<string, NetworkWhen>;
};
export type ScheduleEntry = { platform: string; scheduledFor: string; mediaUrl?: string };

export const emptySchedule = (date = "", time = ""): ScheduleValue => ({ mode: "together", date, time, networks: {} });

// One line per chosen network: a new one starts at the common date
export const withNetworks = (value: ScheduleValue, platforms: string[]): ScheduleValue => ({
  ...value,
  networks: Object.fromEntries(
    platforms.map((p) => [p, value.networks[p] ?? { date: value.date, time: value.time }]),
  ),
});

// What POST /api/posts receives as `schedule`, or null for a single post:
// a network with its own image is a post of its own even when all go together
export const schedulePayload = (
  value: ScheduleValue,
  platforms: string[],
  images: Record<string, string> = {},
): ScheduleEntry[] | null => {
  const ownImage = platforms.some((p) => images[p]);
  if (value.mode === "together" && !ownImage) return null;
  const lines = withNetworks(value, platforms).networks;
  return platforms.map((platform) => {
    const when = value.mode === "together" ? value : lines[platform];
    return {
      platform,
      scheduledFor: new Date(`${when.date}T${when.time}`).toISOString(),
      ...(images[platform] && { mediaUrl: images[platform] }),
    };
  });
};

// Every date filled in (the form checks this before sending)
export const scheduleComplete = (value: ScheduleValue, platforms: string[]) =>
  value.mode === "together"
    ? Boolean(value.date && value.time)
    : platforms.every((p) => {
        const when = withNetworks(value, platforms).networks[p];
        return Boolean(when.date && when.time);
      });

// The dates that will be used, to check none is past
export const scheduleDates = (value: ScheduleValue, platforms: string[]): Date[] =>
  value.mode === "together"
    ? [new Date(`${value.date}T${value.time}`)]
    : platforms.map((p) => {
        const when = withNetworks(value, platforms).networks[p];
        return new Date(`${when.date}T${when.time}`);
      });
