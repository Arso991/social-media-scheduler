import { Router } from "express";
import {
  generatePost,
  getGenerations,
  updateGeneration,
  getPosts,
  schedulePost,
  updatePost,
  deletePost,
} from "../controllers/postController.js";
import { upload } from "../config/multer.js";

const postRouter = Router();

postRouter.get("/", getPosts);
postRouter.get("/generations", getGenerations);
postRouter.patch("/generations/:id", updateGeneration);
postRouter.post("/", upload.single("media"), schedulePost);
postRouter.post("/generate", generatePost);
postRouter.patch("/:id", updatePost);
postRouter.delete("/:id", deletePost);

export default postRouter;
