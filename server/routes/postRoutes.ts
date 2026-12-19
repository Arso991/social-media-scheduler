import { Router } from "express";
import {
  generatePost,
  getGenerations,
  updateGeneration,
  deleteGeneration,
  getPosts,
  schedulePost,
  updatePost,
  deletePost,
  splitPost,
} from "../controllers/postController.js";
import { upload } from "../config/multer.js";

const postRouter = Router();

postRouter.get("/", getPosts);
postRouter.get("/generations", getGenerations);
postRouter.patch("/generations/:id", updateGeneration);
postRouter.delete("/generations/:id", deleteGeneration);
postRouter.post("/", upload.single("media"), schedulePost);
postRouter.post("/generate", generatePost);
postRouter.patch("/:id", updatePost);
postRouter.post("/:id/split", splitPost);
postRouter.delete("/:id", deletePost);

export default postRouter;
