import { Router } from "express";
import {
  generateImage,
  imageOptions,
  searchImages,
  uploadImage,
  useStockImage,
} from "../controllers/imageController.js";
import { Request, Response, NextFunction } from "express";
import multer from "multer";
import { rateLimit } from "express-rate-limit";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const imageUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_IMAGE_BYTES, files: 1 } });

// An imported image is kept in memory until stored: one at a time, 10 MB at most
const uploadOne = (req: Request, res: Response, next: NextFunction) =>
  imageUpload.single("media")(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ message: "Image trop lourde : 10 Mo au plus" });
      return;
    }
    if (error) {
      res.status(400).json({ message: "Choisissez une image" });
      return;
    }
    next();
  });

// Against filling the storage: 30 imports per hour and per user
const uploadLimiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => String((req as Request & { user?: any }).user?._id),
  message: { message: "Trop d'images importées. Réessayez dans une heure." },
  skip: () => process.env.NODE_ENV === "test",
});

const imageRouter = Router();

imageRouter.get("/options", imageOptions);
imageRouter.get("/search", searchImages);
imageRouter.post("/stock", useStockImage);
imageRouter.post("/generate", generateImage);
imageRouter.post("/upload", uploadLimiter, uploadOne, uploadImage);

export default imageRouter;
