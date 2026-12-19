import { Request, Response } from "express";
import { generateAIImage, isAIImageConfigured } from "../services/images/cloudflare.js";
import { QuotaExceededError, withQuota } from "../services/aiQuota.js";
import { toEnglishImagePrompt } from "../services/ai/imagePrompt.js";
import {
  isPixabayImageUrl,
  isStockConfigured,
  searchStockPhotos,
} from "../services/images/pixabay.js";
import { AI_FOLDER, MEDIA_FOLDER, storeBuffer, storeRemote } from "../services/images/storage.js";

// What the image picker can offer
// GET /api/images/options
export const imageOptions = (_req: Request, res: Response) => {
  res.json({ stock: isStockConfigured(), ai: isAIImageConfigured() });
};

// GET /api/images/search?q=
export const searchImages = async (req: Request, res: Response): Promise<void> => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (!q) {
    res.status(400).json({ message: "Saisissez des mots-clés" });
    return;
  }
  if (!isStockConfigured()) {
    res.status(503).json({ message: "La recherche de photos n'est pas configurée sur le serveur" });
    return;
  }
  try {
    res.json(await searchStockPhotos(q));
  } catch (error: any) {
    console.error("Pixabay : échec de la recherche", error?.message);
    res.status(502).json({ message: "La recherche de photos est indisponible. Réessayez plus tard." });
  }
};

// Copy the chosen stock photo to our storage
// POST /api/images/stock  { url }
export const useStockImage = async (req: Request, res: Response): Promise<void> => {
  const { url } = req.body ?? {};
  if (!isPixabayImageUrl(url)) {
    res.status(400).json({ message: "Photo invalide" });
    return;
  }
  try {
    res.status(201).json({ mediaUrl: await storeRemote(url, MEDIA_FOLDER), mediaType: "image" });
  } catch (error: any) {
    console.error("Cloudinary : échec de la copie", error?.message);
    res.status(502).json({ message: "Impossible de récupérer cette photo. Essayez-en une autre." });
  }
};

// POST /api/images/generate  { prompt }
export const generateImage = async (req: Request & { user?: any }, res: Response): Promise<void> => {
  const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  if (!prompt) {
    res.status(400).json({ message: "Décrivez l'image à créer" });
    return;
  }
  if (!isAIImageConfigured()) {
    res.status(503).json({ message: "La création d'images par IA n'est pas configurée sur le serveur" });
    return;
  }
  try {
    const mediaUrl = await withQuota(req.user._id, "image", async () =>
      storeBuffer(await generateAIImage(await toEnglishImagePrompt(prompt)), AI_FOLDER),
    );
    res.status(201).json({ mediaUrl, mediaType: "image" });
  } catch (error: any) {
    if (error instanceof QuotaExceededError) {
      res.status(429).json({ message: error.message });
      return;
    }
    console.error("Image IA : échec", error?.response?.status, error?.message);
    res.status(503).json({
      message: "La création d'image est indisponible (quota du jour atteint ?). Essayez une photo libre.",
    });
  }
};

// Store an image of the user's, before any post exists (composer, post editor)
// POST /api/images/upload  (multipart, field "media")
export const uploadImage = async (req: Request, res: Response): Promise<void> => {
  if (!req.file || !req.file.mimetype.startsWith("image/")) {
    res.status(400).json({ message: "Choisissez une image" });
    return;
  }
  try {
    res.status(201).json({ mediaUrl: await storeBuffer(req.file.buffer, MEDIA_FOLDER), mediaType: "image" });
  } catch (error: any) {
    console.error("Cloudinary : échec de l'envoi", error?.message);
    res.status(502).json({ message: "Impossible d'enregistrer cette image. Réessayez." });
  }
};
