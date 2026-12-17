// Our uploads live in these Cloudinary folders (see postController.ts).
const OUR_FOLDERS = ["social-scheduler/", "ai-generations/"];

export type CloudinaryAsset = { publicId: string; resourceType: string };

// Turns a secure_url we stored back into what the Admin API needs to delete
// it: https://res.cloudinary.com/<cloud>/<type>/upload/[transfo/]v123/<folder>/<name>.<ext>
// Returns null for anything that is not one of our own uploads.
export const assetFromUrl = (
  url: string | undefined | null,
  cloudName = process.env.CLOUDINARY_CLOUD_NAME,
): CloudinaryAsset | null => {
  if (!url || !cloudName) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.hostname !== "res.cloudinary.com") return null;

  const [cloud, resourceType, deliveryType, ...rest] = parsed.pathname
    .split("/")
    .filter(Boolean)
    .map(decodeURIComponent);
  if (cloud !== cloudName || deliveryType !== "upload") return null;

  const versionIndex = rest.findIndex((part) => /^v\d+$/.test(part));
  const path = (versionIndex >= 0 ? rest.slice(versionIndex + 1) : rest).join("/");
  if (!OUR_FOLDERS.some((folder) => path.startsWith(folder))) return null;

  // Images and videos lose their extension in the public_id; raw files keep it.
  const publicId = resourceType === "raw" ? path : path.replace(/\.[^/.]+$/, "");
  return { publicId, resourceType };
};
