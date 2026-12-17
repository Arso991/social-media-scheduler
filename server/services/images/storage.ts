import { cloudinary } from "../../config/cloudinary.js";

// Folders recognised by utils/cloudinaryAssets.ts for clean-up
export const AI_FOLDER = "ai-generations";
export const MEDIA_FOLDER = "social-scheduler";

export const storeBuffer = (buffer: Buffer, folder: string) =>
  new Promise<string>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { resource_type: "image", folder },
      (error, result) => (error || !result ? reject(error) : resolve(result.secure_url)),
    );
    stream.end(buffer);
  });

// Cloudinary fetches the remote file itself
export const storeRemote = async (url: string, folder: string) =>
  (await cloudinary.uploader.upload(url, { resource_type: "image", folder })).secure_url;
