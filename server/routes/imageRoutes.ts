import { Router } from "express";
import {
  generateImage,
  imageOptions,
  searchImages,
  useStockImage,
} from "../controllers/imageController.js";

const imageRouter = Router();

imageRouter.get("/options", imageOptions);
imageRouter.get("/search", searchImages);
imageRouter.post("/stock", useStockImage);
imageRouter.post("/generate", generateImage);

export default imageRouter;
