import { Router } from "express";
import { getVeille } from "../controllers/veilleController.js";

const veilleRouter = Router();

veilleRouter.get("/", getVeille);

export default veilleRouter;
