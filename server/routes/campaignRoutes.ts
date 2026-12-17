import { Router } from "express";
import {
  createCampaign,
  deleteCampaign,
  getCampaign,
  getCampaigns,
  scheduleCampaign,
} from "../controllers/campaignController.js";

const campaignRouter = Router();

campaignRouter.get("/", getCampaigns);
campaignRouter.post("/", createCampaign);
campaignRouter.get("/:id", getCampaign);
campaignRouter.post("/:id/schedule", scheduleCampaign);
campaignRouter.delete("/:id", deleteCampaign);

export default campaignRouter;
