import { Router } from "express";
import { getStats, refreshUserStats } from "../controllers/statsController.js";

const statsRouter = Router();

statsRouter.get("/", getStats);
statsRouter.post("/refresh", refreshUserStats);

export default statsRouter;
