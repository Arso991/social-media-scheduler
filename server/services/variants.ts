// A post can carry one version of its text per network; the main text
// (`content`) is what a network without its own version publishes.
export const VARIANT_PLATFORMS = ["twitter", "linkedin", "facebook", "instagram"] as const;

const MAX_LENGTH = 10_000;

export class VariantsError extends Error {}

// Accepts an object or, from a FormData, a JSON string. Keeps the non-empty
// texts of the given networks only.
export const cleanVariants = (value: unknown, platforms: string[]): Record<string, string> => {
  if (value === undefined || value === null || value === "") return {};
  let raw = value;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      throw new VariantsError("Versions invalides");
    }
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new VariantsError("Versions invalides");
  }
  const clean: Record<string, string> = {};
  for (const [platform, text] of Object.entries(raw)) {
    // Known networks only: anything else could not be a Mongo map key safely
    if (!(VARIANT_PLATFORMS as readonly string[]).includes(platform) || !platforms.includes(platform)) continue;
    if (typeof text !== "string" || !text.trim()) continue;
    if (text.length > MAX_LENGTH) throw new VariantsError("Texte trop long");
    clean[platform] = text.trim();
  }
  return clean;
};

type WithVariants = {
  content: string;
  variants?: Map<string, string> | Record<string, string> | null;
};

// The text a network publishes
export const textFor = (post: WithVariants, platform: string): string => {
  const { variants } = post;
  const version = variants instanceof Map ? variants.get(platform) : variants?.[platform];
  return typeof version === "string" && version.trim() ? version : post.content;
};
