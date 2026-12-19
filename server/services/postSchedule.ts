import { assetFromUrl } from "../utils/cloudinaryAssets.js";
import { VARIANT_PLATFORMS } from "./variants.js";

// One network of a post published at its own date, with its own image if any
export type ScheduleEntry = { platform: string; scheduledFor: Date; mediaUrl?: string };

export class ScheduleError extends Error {}

// Accepts a list or, from a FormData, its JSON string. Null when absent.
export const parseSchedule = (value: unknown): ScheduleEntry[] | null => {
  if (value === undefined || value === null || value === "") return null;
  let raw = value;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      throw new ScheduleError("Dates par réseau invalides");
    }
  }
  if (!Array.isArray(raw) || raw.length === 0) throw new ScheduleError("Dates par réseau invalides");

  const seen = new Set<string>();
  return raw.map((entry) => {
    const { platform, scheduledFor, mediaUrl } = (entry ?? {}) as Record<string, unknown>;
    if (typeof platform !== "string" || !(VARIANT_PLATFORMS as readonly string[]).includes(platform)) {
      throw new ScheduleError("Réseau inconnu");
    }
    if (seen.has(platform)) throw new ScheduleError("Un réseau ne peut avoir qu'une date");
    seen.add(platform);
    const date = new Date(String(scheduledFor));
    if (typeof scheduledFor !== "string" || isNaN(date.getTime())) throw new ScheduleError("Date invalide");
    if (mediaUrl !== undefined && mediaUrl !== null && mediaUrl !== "") {
      if (typeof mediaUrl !== "string" || !assetFromUrl(mediaUrl)) throw new ScheduleError("Image invalide");
      return { platform, scheduledFor: date, mediaUrl };
    }
    return { platform, scheduledFor: date };
  });
};
