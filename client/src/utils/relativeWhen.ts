import { addDays, startOfDay } from "./calendar";

export type Period = "morning" | "afternoon" | "evening";

const period = (date: Date): Period =>
  date.getHours() < 12 ? "morning" : date.getHours() < 18 ? "afternoon" : "evening";

// How far a publication date is, in words: the key under
// `dateField.relative` and what goes in it.
export const relativeWhen = (
  when: Date,
  now: Date,
  locale = "fr",
): { key: string; params?: { count: number; weekday?: string; period?: Period } } => {
  if (when.getTime() <= now.getTime()) return { key: "past" };
  const days = Math.round((startOfDay(when).getTime() - startOfDay(now).getTime()) / 86_400_000);
  if (days === 0) return { key: `today_${period(when)}` };
  if (days === 1) return { key: `tomorrow_${period(when)}` };
  if (days <= 6) {
    const weekday = new Intl.DateTimeFormat(locale, { weekday: "long" }).format(when);
    return { key: "soon", params: { count: days, weekday, period: period(when) } };
  }
  return { key: "later", params: { count: days } };
};

// The coming Monday: next week's when today is a Monday
export const nextMonday = (now: Date) => addDays(startOfDay(now), ((8 - now.getDay()) % 7) || 7);
