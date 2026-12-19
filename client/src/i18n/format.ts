import i18n from "./index";

// Dates and times in the current language, e.g. "16 déc. 2026, 09:30".
export const formatDateTime = (value: string | Date) =>
  new Date(value).toLocaleString(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  });

// A time of day in the current language, e.g. "01:00".
export const formatTime = (value: string | Date) =>
  new Date(value).toLocaleTimeString(i18n.language, { hour: "2-digit", minute: "2-digit" });

// A short date and time for tight spaces, e.g. "lun. 21 déc., 09:00".
export const formatShortDateTime = (value: string | Date) =>
  new Date(value).toLocaleString(i18n.language, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
