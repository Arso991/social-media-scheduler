import { Router } from "express";
import { getAIUsage } from "../controllers/usageController.js";

const usageRouter = Router();

usageRouter.get("/", getAIUsage);

export default usageRouter;
