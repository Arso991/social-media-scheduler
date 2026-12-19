// Calendar arithmetic in the browser's local time. Weeks start on Monday.

export const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

export const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

// "2026-12-16": stable key for a local day, and the format of <input type="date">
export const dayKey = (date: Date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");

// "09:30", the format of <input type="time">
export const timeKey = (date: Date) =>
  `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;

// Every day shown for a month: from the Monday on or before the 1st to the
// Sunday on or after the last day, so always whole weeks.
export const monthGrid = (month: Date): Date[] => {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const start = addDays(first, -((first.getDay() + 6) % 7));
  const end = addDays(last, 6 - ((last.getDay() + 6) % 7));
  const days: Date[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
  return days;
};

// The same time of day, on another day (drag and drop keeps the hour)
export const moveToDay = (original: Date, day: Date) =>
  new Date(
    day.getFullYear(),
    day.getMonth(),
    day.getDate(),
    original.getHours(),
    original.getMinutes(),
  );

export const isPast = (date: Date) => date.getTime() <= Date.now();

// The publication slots of a campaign, in local time: `perWeek` posts spread
// evenly over each 7-day week starting on `start` (YYYY-MM-DD), at `time` (HH:MM).
export const campaignSlots = (start: string, weeks: number, perWeek: number, time: string) => {
  const [year, month, day] = start.split("-").map(Number);
  const [hours, minutes] = time.split(":").map(Number);
  const slots: Date[] = [];
  for (let week = 0; week < weeks; week++) {
    for (let i = 0; i < perWeek; i++) {
      const offset = week * 7 + Math.floor((i * 7) / perWeek);
      slots.push(new Date(year, month - 1, day + offset, hours, minutes));
    }
  }
  return slots;
};

// A campaign where each network has its own hour: the same day as the slot,
// or one or two days later
export type NetworkTime = { offset: 0 | 1 | 2; time: string };

export const networkSlots = (slots: Date[], times: Record<string, NetworkTime>): Record<string, string>[] =>
  slots.map((slot) =>
    Object.fromEntries(
      Object.entries(times).map(([platform, { offset, time }]) => {
        const [hours, minutes] = time.split(":").map(Number);
        const at = new Date(slot.getFullYear(), slot.getMonth(), slot.getDate() + offset, hours, minutes);
        return [platform, at.toISOString()];
      }),
    ),
  );
